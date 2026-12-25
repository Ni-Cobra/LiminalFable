import * as THREE from 'three';
import { CELL, NOWATER, storeyAt, floorOf, ceilOf, finishOf } from './genlib.js';
import { LEVELS } from './worldgen.js';
import { SURFACES } from './textures.js';
import { light } from './post.js';

const MIN_HITS = 12;   // ~1.5% of the view for a secondary patch of dry tile

// A cascade can expose four different waterlines. Most views need just one
// mirror. Layer 1 excludes both water and the creature, even before reveal.
export class Reflection {
  constructor(chunks) {
    this.chunks = chunks;
    this.camera = new THREE.PerspectiveCamera();
    this.camera.layers.set(1);
    this.targets = null;   // (made when first needed: post.js `light` has to ask the renderer)
    this.plane = new THREE.Plane();
    this.clip = new THREE.Vector4();
    this.q = new THREE.Vector4();
    this.forward = new THREE.Vector3();
    this.ray = new THREE.Vector3();
    this.hits = new Map();
    this.recent = new Map();
  }

  // Walk the cells a downward view ray actually crosses. A step up, wall or
  // lintel blocks it at entry. A floor (or water) is hit inside a cell.
  trace(eye, ray) {
    const { chunks, hits } = this, { polished } = SURFACES[chunks.level], { water, open } = LEVELS[chunks.level];
    let x = Math.floor(eye.x / CELL), z = Math.floor(eye.z / CELL);
    const sx = Math.sign(ray.x), sz = Math.sign(ray.z);
    const dx = CELL / Math.abs(ray.x), dz = CELL / Math.abs(ray.z);
    let tx = sx ? ((sx > 0 ? x + 1 : x) * CELL - eye.x) / ray.x : Infinity;
    let tz = sz ? ((sz > 0 ? z + 1 : z) * CELL - eye.z) / ray.z : Infinity;
    for (let t = 0; t < 110;) {
      const c = chunks.cell(x, z, eye.y);
      if (!c) return;
      const i = chunks.ci, y = eye.y + t * ray.y;
      const s = storeyAt(c, i, y), f = floorOf(c, i, s), ceil = ceilOf(c, i, s);
      const wet = !s && c.wat[i] > f + .02;
      const h = wet ? c.wat[i] : f;
      if (y < h || y > ceil) return;
      t = Math.min(tx, tz);
      if (eye.y + t * ray.y <= h) {
        const layer = finishOf(c, i, s);
        if (!wet && !(polished & (1 << layer))) return;
        // The estate's collision cells include the tops of chests, tables
        // and shelves. Only the ground, steps into houses and flats take light.
        if (open && h > .41 && Math.abs(h - 3.4) > .01) return;
        // The deck is 5 cm above its pool. Give both the waterline's view
        // even in a dry corridor, so seeing a pool doesn't shift the tiles.
        const plane = Math.round((water && !wet ? h - .05 : h) * 100) / 100;
        hits.set(plane, (hits.get(plane) || 0) + (wet ? MIN_HITS : 1));
        return;
      }
      if (tx === t) { x += sx; tx += dx; }
      if (tz === t) { z += sz; tz += dz; }
    }
  }

  surfaces(camera) {
    const { ray, hits, recent } = this, a = camera.projectionMatrix.elements;
    if (this.level !== this.chunks.level) {
      recent.clear();
      this.level = this.chunks.level;
    }
    if (this.level < 0) return [];   // (nothing there yet)
    // All the mall's shop floors and concourses share one continuous slab.
    // (or one above another, too far apart to be seen at once: the one they stand on)
    const { slab } = LEVELS[this.level];
    if (slab) return [slab === true ? 0 : slab.find((h) => camera.position.y > h) ?? slab.at(-1)];
    hits.clear();
    // Stagger the samples in both directions. Straight rows can miss a
    // whole run of water at a shallow angle, e.g. beyond the next weir.
    for (let i = 0; i < 768; i++) {
      const x = (i * .754877666 % 1) * 2 - 1, y = (i * .569840291 % 1) * 2 - 1;
      ray.set(x / a[0], y / a[5], -1).applyQuaternion(camera.quaternion);
      if (ray.y < 0) this.trace(camera.position, ray);
    }
    // At grazing angles a pool can fall between samples for a few frames.
    // Remember the height briefly, always redrawing it from the current eye.
    if (!hits.size) recent.clear();
    for (const [h, age] of recent) {
      if (age >= 6 || camera.position.y <= h) { recent.delete(h); continue; }
      if ((hits.get(h) || 0) < MIN_HITS) {
        hits.set(h, MIN_HITS - 1 - age);
        recent.set(h, age + 1);
      }
    }
    const heights = [...hits.keys()].sort((a, b) => hits.get(b) - hits.get(a))
      .filter((h, i) => !i || hits.get(h) >= MIN_HITS || recent.has(h)).slice(0, 4);
    for (const h of heights) if (hits.get(h) >= MIN_HITS) recent.set(h, 0);
    return heights;
  }

  // off: no mirrors at all
  render(renderer, scene, camera, width, height, off = false) {
    this.targets ||= Array.from({ length: 4 }, () => new THREE.WebGLRenderTarget(4, 4, { ...light(renderer), generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }));
    const world = this.chunks.worldMat.uniforms;
    const planes = world.uPlanes.value, maps = world.uMirrors.value;
    world.uMirrorPx.value.set(1 / width, 1 / height);
    // Never sample a render target while drawing to it. Publish all the
    // mirrors together, including clearing slots no longer in view.
    maps.fill(null);
    planes.setScalar(NOWATER);
    if (off || scene?.background) return;   // (what has a background of its own has nothing of the world in it: wreck.js)
    const heights = this.surfaces(camera);
    if (heights.length) this.chunks.coarse?.(true);
    for (let i = 0; i < heights.length; i++) {
      const h = heights[i], target = this.targets[i];
      if (camera.position.y <= h + .015 || !this.reflect(camera, h)) {
        heights[i] = NOWATER;
        continue;
      }
      const shift = i < 2 ? 1 : 2;
      target.setSize(Math.max(4, width >> shift), Math.max(4, height >> shift));
      renderer.setRenderTarget(target);
      renderer.render(scene, this.camera);
    }
    if (heights.length) this.chunks.coarse?.(false);
    for (let i = 0; i < heights.length; i++) if (heights[i] !== NOWATER) {
      planes.setComponent(i, heights[i]);
      maps[i] = this.targets[i].texture;
    }
  }

  reflect(camera, h) {
    const m = this.camera;
    m.position.copy(camera.position);
    m.position.y = 2 * h - m.position.y;
    m.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    m.up.y *= -1;
    camera.getWorldDirection(this.forward);
    this.forward.y *= -1;
    m.lookAt(this.forward.add(m.position));
    m.updateMatrixWorld();
    m.projectionMatrix.copy(camera.projectionMatrix);

    // Oblique near plane (Lengyel): discard the room underneath the reflecting floor.
    const plane = this.plane;
    plane.normal.set(0, 1, 0); plane.constant = -h - .007;
    plane.applyMatrix4(m.matrixWorldInverse);
    const clip = this.clip.set(...plane.normal, plane.constant);
    const q = this.q.set(Math.sign(clip.x), Math.sign(clip.y), 1, 1).applyMatrix4(camera.projectionMatrixInverse);
    const dot = clip.dot(q);
    if (dot < .001) return false;
    clip.multiplyScalar(2 / dot);
    const a = m.projectionMatrix.elements;
    a[2] = clip.x; a[6] = clip.y; a[10] = clip.z + 1; a[14] = clip.w;
    m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
    return true;
  }
}
