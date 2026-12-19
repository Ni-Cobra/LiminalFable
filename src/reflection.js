import * as THREE from 'three';
import { CELL } from './genlib.js';

// One half-resolution mirror. Layer 1 contains static scenery only: a reflection
// cannot give away a creature before the game's sight test. No recursive water.
export class Reflection {
  constructor(chunks) {
    this.chunks = chunks;
    this.camera = new THREE.PerspectiveCamera();
    this.camera.layers.set(1);
    this.target = new THREE.WebGLRenderTarget(4, 4, {
      type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
    });
    this.plane = new THREE.Plane();
    this.clip = new THREE.Vector4();
    this.q = new THREE.Vector4();
    this.forward = new THREE.Vector3();
    this.matrix = new THREE.Matrix4();
  }

  surface(eye) {
    const chunks = this.chunks;
    if (chunks.level === 2) return 0;
    if (chunks.level === 3) {
      const room = chunks.cell(Math.floor(eye.x / CELL), Math.floor(eye.z / CELL));
      if (room && room.C[chunks.ci] >= 7) return 0;
    }
    if (chunks.level !== 1) return null;
    // Search near to far, retaining the level of the pool underfoot while swimming.
    const gx = Math.floor(eye.x / CELL), gz = Math.floor(eye.z / CELL);
    for (let r = 0; r <= 36; r += 2) for (let s = -r; s <= r; s += 2) {
      for (let k = 0; k < 4; k++) {
        const c = chunks.cell(gx + (k < 2 ? s : k === 2 ? r : -r), gz + (k > 1 ? s : k === 0 ? r : -r));
        if (c && c.wat[chunks.ci] > c.F[chunks.ci] + .02) return c.wat[chunks.ci];
      }
    }
    return null;
  }

  render(renderer, scene, camera, width, height) {
    const world = this.chunks.worldMat.uniforms, water = this.chunks.waterMat.uniforms;
    world.uMirror.value = water.uMirror.value = null;
    world.uPlane.value = water.uPlane.value = -10000;
    const h = this.surface(camera.position);
    if (h === null || camera.position.y <= h + .015) return;
    this.target.setSize(Math.max(4, width >> 1), Math.max(4, height >> 1));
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
    if (dot < .001) return;
    clip.multiplyScalar(2 / dot);
    const a = m.projectionMatrix.elements;
    a[2] = clip.x; a[6] = clip.y; a[10] = clip.z + 1; a[14] = clip.w;
    m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
    this.matrix.multiplyMatrices(m.projectionMatrix, m.matrixWorldInverse);
    renderer.setRenderTarget(this.target);
    renderer.render(scene, m);
    world.uMirror.value = water.uMirror.value = this.target.texture;
    world.uMirrorVP.value = water.uMirrorVP.value = this.matrix;
    world.uPlane.value = water.uPlane.value = h;
  }
}
