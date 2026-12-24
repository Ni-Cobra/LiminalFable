import * as THREE from 'three';
import { CELL, NOWATER, storeyAt, floorOf, ceilOf, finishOf } from './genlib.js';
import { PANE_FLOATS } from './details.js';

const MIN_HITS = 12;   // ~1.5% of the view for a secondary patch of dry tile

// Floors that take a planar reflection, by texture layer. Use the same mask
// when picking planes on the CPU and shading their receivers on the GPU.
export const POLISHED = [
  [7],                           // office lino
  [0, 1, 2, 3, 6, 7],           // pool tile
  [0, 1, 3, 14, 19, 20],        // terrazzo, slabs, vinyl, wood, checker and quarry tile
  [2, 14, 18],                  // sports hall boards, wet room tile, corridor vinyl
  [0, 1, 14, 16, 19, 21, 22],   // streets, paving and hard floors
  [2, 18],                      // playground lino, washroom tile
].map(layers => layers.reduce((mask, l) => mask | (1 << l), 0));

// Mirrors on walls. One of them at a time is alive (with all others in the same plane: a row along a wall is
// one mirror): the one that fills most of the picture, no further than GLASS[1] (m). It comes to life between the two.
const GLASS = [8.5, 11];

const UP = new THREE.Vector3(0, 1, 0);

// A cascade can expose four different waterlines. Most views need just one
// mirror. Layer 1 excludes both water and the creature, even before reveal
// (it has no reflection), and has all of the operator, whom the lens sees only parts of (body.js).
export class Reflection {
  constructor(chunks) {
    this.chunks = chunks;
    this.camera = new THREE.PerspectiveCamera();
    this.camera.layers.set(1);
    this.targets = Array.from({ length: 4 }, () => new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
    }));
    this.plane = new THREE.Plane();
    this.clip = new THREE.Vector4();
    this.q = new THREE.Vector4();
    this.forward = new THREE.Vector3();
    this.ray = new THREE.Vector3();
    this.hits = new Map();
    this.recent = new Map();
    // the mirror on a wall: its plane (null: none in sight), and how much of it there is
    this.pane = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    this.glass = null; this.held = '';
    this.wall = new THREE.Plane(); this.floor = new THREE.Plane();
    this.frustum = new THREE.Frustum(); this.box = new THREE.Box3(); this.m = new THREE.Matrix4();
    this.before = this.after = null;   // called round the drawing of what is only ever seen in a reflection (main.js: body.js)
  }

  // Which mirror to look into. Its panes: details.js
  look(camera) {
    const { chunks, box } = this, eye = camera.position, seen = new Map();
    this.glass = null;
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const c of chunks.map.values()) if (c.panes?.length) {
      const P = c.panes;
      for (let k = 0; k < P.length; k += PANE_FLOATS) {
        const dx = eye.x - P[k], dy = eye.y - P[k + 1], dz = eye.z - P[k + 2], nx = P[k + 5], nz = P[k + 6], off = dx * nx + dz * nz, d = Math.hypot(dx, dy, dz);
        if (off < .06 || d > GLASS[1]) continue;
        const w = P[k + 3] / 2, h = P[k + 4] / 2, a = Math.abs(nz) * w, b = Math.abs(nx) * w;
        box.min.set(P[k] - a, P[k + 1] - h, P[k + 2] - b); box.max.set(P[k] + a, P[k + 1] + h, P[k + 2] + b);
        if (!this.frustum.intersectsBox(box) || !this.clear(eye, P[k] + nx * .1, P[k + 1], P[k + 2] + nz * .1)) continue;
        const flat = P[k] * nx + P[k + 2] * nz, key = `${nx.toFixed(2)},${nz.toFixed(2)},${flat.toFixed(2)}`;
        const g = seen.get(key) || { key, nx, nz, flat, size: 0, d: 1e9 };
        g.size += P[k + 3] * P[k + 4] * off / Math.max(d, .8) ** 3; g.d = Math.min(g.d, d);
        seen.set(key, g);
      }
    }
    let best = null, most = 0;
    for (const g of seen.values()) { const s = g.size * (g.key === this.held ? 2 : 1); if (s > most) { most = s; best = g; } }
    this.held = best?.key || '';
    if (best) { this.glass = this.wall; this.wall.normal.set(best.nx, 0, best.nz); this.wall.constant = -best.flat; this.near = 1 - Math.max(0, Math.min(1, (best.d - GLASS[0]) / (GLASS[1] - GLASS[0]))); }
  }
  // is there nothing but air between the eye and there?
  clear(eye, x, y, z) {
    const dx = x - eye.x, dy = y - eye.y, dz = z - eye.z, n = Math.ceil(Math.hypot(dx, dz) / .3);
    for (let k = 1; k < n; k++) {
      const h = eye.y + dy * k / n, c = this.chunks.cell(Math.floor((eye.x + dx * k / n) / CELL), Math.floor((eye.z + dz * k / n) / CELL), h);
      if (!c) return false;
      const i = this.chunks.ci, s = storeyAt(c, i, h);
      if (h < floorOf(c, i, s) || h > ceilOf(c, i, s)) return false;
    }
    return true;
  }

  // Walk the cells a downward view ray actually crosses. A step up, wall or
  // lintel blocks it at entry. A floor (or water) is hit inside a cell.
  trace(eye, ray) {
    const { chunks, hits } = this, level = chunks.level;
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
        if (!wet && !(POLISHED[level] & (1 << layer))) return;
        // The estate's collision cells include the tops of chests, tables
        // and shelves. Only the ground, steps into houses and flats take light.
        if (level === 4 && h > .41 && Math.abs(h - 3.4) > .01) return;
        // The deck is 5 cm above its pool. Give both the waterline's view
        // even in a dry corridor, so seeing a pool doesn't shift the tiles.
        const plane = Math.round((level === 1 && !wet ? h - .05 : h) * 100) / 100;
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
    // All the mall's shop floors and concourses share one continuous slab.
    if (this.level === 2) return [0];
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
      .filter((h, i) => !i || hits.get(h) >= MIN_HITS || recent.has(h)).slice(0, this.targets.length);
    for (const h of heights) if (hits.get(h) >= MIN_HITS) recent.set(h, 0);
    return heights;
  }

  render(renderer, scene, camera, width, height) {
    const world = this.chunks.worldMat.uniforms, water = this.chunks.waterMat.uniforms;
    const planes = world.uPlanes.value, maps = world.uMirrors.value;
    water.uPlanes.value = planes;
    water.uMirrors.value = maps;
    water.uMirrorPx.value = world.uMirrorPx.value.set(1 / width, 1 / height);
    // Never sample a render target while drawing to it. Publish all the
    // mirrors together, including clearing slots no longer in view.
    maps.fill(null);
    planes.setScalar(NOWATER);
    const heights = this.surfaces(camera), glass = this.chunks.glassMat.uniforms;
    this.look(camera);
    glass.uMirror.value = null; glass.uPlane.value.set(0, 0, 0, 0);
    this.before?.();
    if (this.glass && this.reflect(camera, this.wall, .004)) {
      this.pane.setSize(Math.max(4, width * .6 | 0), Math.max(4, height * .6 | 0));
      renderer.setRenderTarget(this.pane);
      renderer.render(scene, this.camera);
      glass.uPlane.value.set(this.wall.normal.x, this.wall.normal.z, -this.wall.constant, this.near);
    }
    for (let i = 0; i < heights.length; i++) {
      const h = heights[i], target = this.targets[i];
      if (camera.position.y <= h + .015 || !this.reflect(camera, this.floor.set(UP, -h), .007)) {
        heights[i] = NOWATER;
        continue;
      }
      const shift = i < 2 ? 1 : 2;
      target.setSize(Math.max(4, width >> shift), Math.max(4, height >> shift));
      renderer.setRenderTarget(target);
      renderer.render(scene, this.camera);
    }
    this.after?.();
    if (glass.uPlane.value.w) { glass.uMirror.value = this.pane.texture; glass.uPx.value.set(1 / width, 1 / height); }
    for (let i = 0; i < heights.length; i++) if (heights[i] !== NOWATER) {
      planes.setComponent(i, heights[i]);
      maps[i] = this.targets[i].texture;
    }
  }

  // The eye behind a mirror (a plane in the world), which sees the room the other way round. What is less than `clear` in front of it is left out
  reflect(camera, mirror, clear) {
    const m = this.camera, n = mirror.normal, back = (v) => v.addScaledVector(n, -2 * n.dot(v));
    m.position.copy(camera.position).addScaledVector(n, -2 * mirror.distanceToPoint(camera.position));
    back(m.up.set(0, 1, 0).applyQuaternion(camera.quaternion));
    back(camera.getWorldDirection(this.forward));
    m.lookAt(this.forward.add(m.position));
    m.updateMatrixWorld();
    m.projectionMatrix.copy(camera.projectionMatrix);

    // Oblique near plane (Lengyel): discard the room behind the mirror.
    const plane = this.plane;
    plane.normal.copy(n); plane.constant = mirror.constant - clear;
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
