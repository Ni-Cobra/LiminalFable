// The person holding the camcorder, as far as the picture ever shows them: hands and sleeves on a wall or an edge, shoes and
// trousers when the lens looks down, and all of them in a mirror, a wet floor or a pool. Nothing here moves
// anybody: the operator is simulated by handheld.js, legs.js, climb.js and slide.js, and this puts cloth and skin
// on the joints they leave behind, once a frame. It never touches the lens; what comes too near it is not drawn.
//
// The lens sees layer 0, the reflections layer 1 (reflection.js). The shapes are figure.js's.
import * as THREE from 'three';
import { CELL, storeyAt, WALK_NY } from './genlib.js';
import { COMMON, DARK, FARFOG, LAMPLIGHT, NFEET } from './materials.js';
import { hand, shoe, head, camcorder, trouser, sleeve, trunk, wardrobe, handBones, blend, POSES, BONES } from './figure.js';
import { bend, clamp, unit } from './kinematics.js';

const THIGH = .476, SHIN = .464, UPPER = .315, FORE = .29;
const EYE = 1, MIRROR = 2;                  // layer masks
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const ease = (x) => { const t = unit(x); return t * t * (3 - 2 * t); };
const UP = V(0, 1, 0), LEFT = V(-1, 1, 1), ONE = V(1, 1, 1);
const A = V(), Bv = V(), C = V(), D = V(), X = V(), M4 = new THREE.Matrix4(), Q = new THREE.Quaternion();

// A point that is where it is told to be, but takes a moment to get there when what it is told by has changed
// (from the floor to a wall, off a slide): what it is out by then fades, in the frame of the body.
class Drawn {
  constructor() { this.p = V(); this.rel = V(); this.err = V(); }
  set(t, root, fade, jump) {
    A.subVectors(t, root);
    if (jump) this.err.copy(this.rel).sub(A);
    this.err.multiplyScalar(fade);
    this.rel.copy(A).add(this.err);
    this.p.copy(root).add(this.rel);
    return this.p;
  }
}
// which way a thing is turned: fingers (or shin) along y, its back along z
function facing(out, y, z) {
  C.copy(y).normalize(); X.crossVectors(C, z).normalize(); D.crossVectors(X, C);
  return out.setFromRotationMatrix(M4.makeBasis(X, C, D));
}

// ------------------------------------------------------------------------------------------
// One surface for all of them. The light is that of the cells they are in, like a ball's (toys.js), and which side it comes from;
// the lamp, the blackouts and the darkness the creature carries are the world's own uniforms.
// ------------------------------------------------------------------------------------------
function skinOf(world, shared, bones) {
  return new THREE.ShaderMaterial({
    defines: bones ? { BONES } : {},
    uniforms: { ...world, ...shared, uLit: { value: V(0, 0, 0) }, uTint: { value: V(1, 1, 1) }, uWear: { value: V(1, 1, 1) }, ...(bones ? { uBones: { value: bones } } : {}) },
    vertexShader: /* glsl */ `
      attribute vec4 aColour; attribute float aCrease; attribute vec3 aRest;
      varying vec3 vW, vN, vRest; varying vec4 vColour; varying float vCrease;
      #ifdef BONES
      attribute vec3 aBone; uniform mat4 uBones[BONES];
      #endif
      void main(){
        vec3 p = position, n = normal;
        #ifdef BONES
        mat4 b = uBones[int(aBone.x + .5)] * (1. - aBone.z) + uBones[int(aBone.y + .5)] * aBone.z;
        p = (b * vec4(p, 1.)).xyz; n = mat3(b) * n;
        #endif
        vec4 w = modelMatrix * vec4(p, 1.);
        vW = w.xyz; vN = mat3(modelMatrix) * n; vRest = aRest; vColour = aColour; vCrease = aCrease;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uFogCol, uWaterTint; uniform float uFogDen, uTime;
      uniform vec4 uPanic, uDark; uniform float uDarkR; uniform vec3 uFeet[${NFEET}];
      uniform vec3 uLit, uTint, uWear, uSide, uLens; uniform vec4 uBack; uniform vec3 uBackDir; uniform vec2 uWet; uniform float uPool, uEye, uGlowLamp, uThin;
      varying vec3 vW, vN, vRest; varying vec4 vColour; varying float vCrease;
      ${COMMON}
      ${DARK}
      ${FARFOG}
      ${LAMPLIGHT}
      void main(){
        // nothing of them is ever right up against the glass
        float gap = distance(vW, uLens);
        if (uEye > .5 && (gap < .2 || uThin > 0.) && smoothstep(.1, .2, gap) * (1. - uThin) < h21(gl_FragCoord.xy * .37) + .001) discard;
        vec3 view = cameraPosition - vW; float dist = length(view); vec3 E = view / max(dist, .001);
        vec3 N = normalize(vN); if (!gl_FrontFacing) N = -N;
        int mat = int(vColour.a + .5);
        vec3 c = vColour.rgb; float gloss = .03, tight = 9., wrap = .1;
        float grain = vn(vRest.xy * vec2(190., 260.) + vRest.z * 300.);
        if (mat == 1) {
          c = uWear * mix(vec3(1.), vec3(1.05, .78, .74), vColour.r) + vec3(.1, .08, .08) * vColour.g;
          c *= .92 + .16 * vn(vRest.xy * 420. + vRest.z * 377.); gloss = .05 + .09 * vColour.g; tight = 22.; wrap = .32;
        } else if (mat == 0) {          // denim: a twill, paler where it is worn, two rows of stitching down the side
          float rib = .5 + .5 * sin((vRest.x * 420. + vRest.y * 900.));
          c = uWear * (.72 + .22 * rib * exp(-dist * .7) + .28 * vn(vRest.xy * vec2(9., 14.))) * (.86 + .3 * grain);
          c = mix(c, c * 1.5 + .012, .5 * smoothstep(.13, .0, abs(vRest.y - .47)) * (.4 + .6 * vn(vRest.xy * 31.)));
          float seam = min(vRest.x, 1. - vRest.x); c *= .7 + .3 * smoothstep(.0, .012, seam);
        } else if (mat == 2) {          // the jacket: a dull weave, ribbed at the cuff and the hem
          c = uWear * vColour.rgb * (.84 + .2 * grain + .12 * vn(vRest.xy * 13.));
          gloss = .045; tight = 6.;
        } else if (mat == 3) { c *= .84 + .3 * vn(vRest.xz * 210. + vRest.y * 170.); c *= .82 + .26 * vn(vRest.xz * 24.); }
        else if (mat == 4) { c *= .55 + .9 * vn(vec2(atan(vRest.x, vRest.z) * 70., vRest.y * 24.)); gloss = .07; tight = 14.; }
        else if (mat == 5) { gloss = .1; tight = 26.; }
        else if (mat == 6) { gloss = .8; tight = 90.; }
        if (uWet.x > .01 && mat != 6 && mat != 7) {   // wet through, up to where the water came
          float w = uWet.x * smoothstep(.05, -.05, vW.y - uWet.y - .05 * vn(vRest.xy * 40.));
          c *= 1. - (mat == 1 ? .12 : .45) * w; gloss += .1 * w; tight = mix(tight, 34., w);
        }
        float lit = mix(uLit.x, uLit.y, smoothstep(.1, 1.3, vW.y - uLit.z)) * power(vW);
        vec3 light = uTint * lit;
        if (uPanic.x > 0.) light *= mix(1., mix(.22, 1., smoothstep(uPanic.w - .06, uPanic.w + .06, vn(vW.xz * .05 + uPanic.yz))), uPanic.x);
        float shut = uDark.w > 0. ? dark(vW, true) : 1.;
        light *= shut;
        vec3 L = normalize(uSide), H = normalize(L + E);
        float facing = max(0., (dot(N, L) + wrap) / (1. + wrap)), ao = mix(.3, 1., vCrease);
        float shade = .47 + .17 * N.y + .55 * facing;
        vec3 bleed = mat == 1 ? pow(vec3(ao), vec3(.62, 1.12, 1.2)) : vec3(ao);
        vec3 col = c * light * shade * bleed + light * gloss * pow(max(0., dot(N, H)), tight) * ao;
        vec3 beam = lamp(vW, N) * shut;
        col += beam * (c * bleed + gloss * .5 * pow(max(0., dot(N, E)), 30.));
        if (uBack.w > 0.) {   // their own lamp, come back off the glass they are looking into
          vec3 l = uBack.xyz - vW; float d = length(l); l /= max(d, .001);
          float k = dot(-l, uBackDir);
          col += vec3(1., .85, .62) * c * bleed * uBack.w * (.75 * smoothstep(.86, .99, k) + .03) / (.9 + .2 * d * d) * (.15 + .85 * max(0., dot(N, l)));
        }
        if (mat == 7) col = c * mix(.35 * lit, 13., uGlowLamp) * vec3(1., .86, .64);
        if (mat == 8) col = vec3(.9, .03, .02);
        if (mat == 6) col += light * .16 * smoothstep(.55, .9, N.y * .3 + vn(vRest.xy * 34.));
        if (vW.y < uPool) {
          float dep = uPool - vW.y;
          col *= mix(vec3(1.), uWaterTint, 1. - exp(-dep * 1.6)) * (dep > 2.5 ? exp(-(dep - 2.5) * .2) : 1.);
          col += col * caustic(vW.xz + vW.y * .7, uTime) * exp(-dep * .5) * .9;
        }
        vec3 haze = uFogCol * (.04 + .75 * min(1.3, lit));
        col = mix(haze, col, exp(-pow(dist * uFogDen, 2.)));
        gl_FragColor = vec4(mix(col, uFarCol, farFog(dist)), 1.);
      }`,
  });
}
function geometry(g) {
  const b = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(a instanceof Float32Array ? a : new Float32Array(a), n);
  b.setAttribute('position', f(g.pos, 3)); b.setAttribute('normal', f(g.norm, 3)); b.setAttribute('aColour', f(g.col, 4)); b.setAttribute('aCrease', f(g.crease, 1));
  b.setAttribute('aRest', g.rest ? f(g.rest, 3) : b.attributes.position);
  if (g.bones) b.setAttribute('aBone', f(g.bones, 3));
  b.setIndex(g.index);
  return b;
}

export class Body {
  // uniforms: the world material's (shared)
  constructor(scene, chunks, uniforms) {
    this.chunks = chunks; this.scene = scene; this.world = uniforms;
    this.shared = { uSide: { value: V(.2, 1, .1) }, uLens: { value: V() }, uBack: { value: new THREE.Vector4() }, uBackDir: { value: V(0, 0, 1) }, uWet: { value: new THREE.Vector2(0, -1e4) }, uPool: { value: -1e4 }, uEye: { value: 1 }, uThin: { value: 0 }, uGlowLamp: { value: 0 } };
    this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; scene.add(this.group);
    this.parts = []; this.ready = false; this.seed = null;
    this.root = V(-1e6, 0, 0); this.mode = ''; this.gripped = [1, 1];
    this.low = this.high = .2; this.soak = 0; this.t = 0;
    const two = (make) => [make(0), make(1)];
    this.legs = two((i) => ({ side: i ? 1 : -1, hip: new Drawn(), ankle: new Drawn(), knee: V(), q: new THREE.Quaternion(), tilt: 0, foot: V() }));
    this.arms = two((i) => ({ side: i ? 1 : -1, shoulder: new Drawn(), at: new Drawn(), wrist: V(), elbow: V(), q: new THREE.Quaternion(), pose: { f: [0, 0, 0], t: [0, 0, 0], spread: 0 }, bones: new Float32Array(BONES * 16), pad: V(), eye: false }));
    this.pelvis = new Drawn(); this.chest = new Drawn(); this.skull = new Drawn();
    for (const a of this.arms) blend(a.pose, POSES.hold, POSES.hold, 0);
    this.build();
  }
  // The shapes take a moment to work out: one after another, between frames, while the first level is still on its way.
  build() {
    const jobs = [
      () => { this.look = wardrobe(1); this.gShoe = shoe(this.look.shoe); },
      () => { this.gHand = hand(); },
      () => { this.gHead = head([1, 1, 1]); },
      () => {
        const add = (g, mask, wear, bones) => {
          const mesh = new THREE.Mesh(geometry(g), skinOf(this.world, this.shared, bones));
          mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.userData = { wear, tube: g.shape ? g : null };
          mesh.layers.mask = mask;
          this.group.add(mesh); this.parts.push(mesh);
          return mesh;
        };
        this.shoes = [0, 1].map(() => add(this.gShoe, EYE | MIRROR, 'shoe'));
        this.trousers = [0, 1].map((i) => add(trouser(i + 1), EYE | MIRROR, 'jeans'));
        this.sleeves = [0, 1].map((i) => add(sleeve(i + 3), MIRROR, 'jacket'));
        this.hands = [0, 1].map((i) => add(this.gHand, MIRROR, 'skin', this.arms[i].bones));
        this.trunk = add(trunk(), EYE | MIRROR, 'jacket');
        this.head = add(this.gHead, MIRROR, 'skin');
        this.case = add(camcorder(), MIRROR, null);
        this.shadows = [0, 1].map(() => {
          const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, blending: THREE.MultiplyBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, uniforms: { uK: { value: 0 } },
            vertexShader: 'varying vec2 vP; void main(){ vP = position.xy * 2.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
            fragmentShader: 'varying vec2 vP; uniform float uK; void main(){ float r = length(max(abs(vP) - vec2(.12, .45), 0.) / vec2(.88, .55)); gl_FragColor = vec4(vec3(1. - uK * pow(max(0., 1. - r), 1.6)), 1.); }',
          }));
          m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = 1.5; this.group.add(m);
          return m;
        });
        this.dress(this.seed ?? 1);
        this.group.visible = false; this.ready = true;
      },
    ];
    const next = () => { jobs.shift()(); if (jobs.length) setTimeout(next, 0); };
    setTimeout(next, 0);
  }
  get materials() { return this.ready ? [this.shoes[0].material, this.hands[0].material, this.shadows[0].material] : []; }
  // every world has been walked through by somebody else
  dress(seed) {
    this.seed = seed;
    if (!this.parts.length) return;
    const w = wardrobe(seed), old = this.look.shoe;
    for (const m of this.parts) if (m.userData.wear) m.material.uniforms.uWear.value.set(...w[m.userData.wear]);
    // (the shoe, the hair: painted on)
    const c = this.shoes[0].geometry.attributes.aColour, paint = (c, test) => { for (let i = 0; i < c.count; i++) test(i); c.needsUpdate = true; };
    paint(c, (i) => { const k = c.getY(i) / old[1]; if (Math.abs(c.getX(i) - old[0] * k) + Math.abs(c.getZ(i) - old[2] * k) < 1e-4 && k < 1.01) c.setXYZ(i, w.shoe[0] * k, w.shoe[1] * k, w.shoe[2] * k); });
    this.shoes[1].geometry.dispose(); this.shoes[1].geometry = this.shoes[0].geometry;
    const h = this.head.geometry.attributes.aColour;
    paint(h, (i) => { if (h.getW(i) === 4) h.setXYZ(i, ...w.hair); });
    // (under the hem of the jacket: the trousers)
    const j = this.trunk.geometry.attributes.aColour, rest = this.trunk.geometry.attributes.aRest;
    paint(j, (i) => { if (rest.getY(i) < .205) j.setXYZ(i, ...w.jeans.map((v, k) => v / w.jacket[k])); });
    this.look = w;
  }
  hide() { this.group.visible = false; }

  // how bright it is at a point, as the cells there have it
  bright(x, y, z) {
    const c = this.chunks.cell(Math.floor(x / CELL), Math.floor(z / CELL), y);
    if (!c?.lit) return null;
    const i = this.chunks.ci;
    if (c.F[i] > 5000) return null;
    const k = storeyAt(c, i, y, .4);
    return (k ? c.decks[k - 1] : c).lit[i] / 255;
  }
  light(dt, p) {
    // (hauling out of a pool: by the light on its edge, not at its bottom)
    const o = p.climb || p, y = (p.climb ? o.y : p.y) + .5, here = this.bright(o.x, y, o.z), k = 1 - Math.exp(-dt * 7), S = this.shared.uSide.value;
    if (here !== null) {
      let x = 0, z = 0, sum = here, n = 1;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const l = this.bright(o.x + a * 1.1, y, o.z + b * 1.1); if (l !== null) { x += a * (l - here); z += b * (l - here); sum += l; n++; } }
      const l = Math.max(.012, .5 * here + .5 * sum / n), s = 2.6 / (l + .08);
      this.low += (l * .9 - this.low) * k; this.high += (l * 1.06 - this.high) * k;
      S.x += (clamp(x * s, -1.4, 1.4) + .12 - S.x) * k; S.y = 1; S.z += (clamp(z * s, -1.4, 1.4) + .08 - S.z) * k;
    }
    for (const m of this.parts) m.material.uniforms.uLit.value.set(this.low, this.high, p.y);
    const f = this.world.uFlickCol.value; for (const m of this.parts) m.material.uniforms.uTint.value.set(.55 + .45 * f.x, .55 + .45 * f.y, .55 + .45 * f.z);
  }

  // ------------------------------------------------------------------------------------------
  // How they stand, hang or sit this frame. camera: the lens, where it is about to be drawn from
  // glow: how bright the camcorder's lamp is; shown: may anything of them be seen at all (not flying about in noclip)
  // ------------------------------------------------------------------------------------------
  update(dt, p, camera, glow, shown = true) {
    if (!this.ready) return;
    this.group.visible = shown;
    if (!shown) { this.mode = ''; return; }
    const b = p.body, L = b.legs, wall = p.climber, sl = p.slide, lens = camera.position, U = this.shared;
    this.t += dt;
    const root = D0.set(p.x, p.camFeet, p.z), mode = wall.on ? (wall.mantle ? 'mantle' : 'wall') : sl.on ? 'slide' : p.climb ? 'edge' : p.swimming ? 'swim' : p.grounded ? 'foot' : 'air';
    const cut = root.distanceTo(this.root) > 2.5, jump = !cut && mode !== this.mode;
    this.root.copy(root); this.mode = mode;
    const fade = cut ? 0 : Math.exp(-dt * (mode === 'foot' ? 15 : 9));
    const at = (o, t, f = fade) => { if (cut) o.err.set(0, 0, 0); return o.set(t, root, f, jump); };

    // ---- the trunk
    const N = W.N.set(0, 0, 1), up = W.up.set(0, 1, 0), side = W.side.set(Math.cos(L.twist.x), 0, -Math.sin(L.twist.x));
    let sit = null;
    if (wall.on) {
      // hanging back on straight arms: the shoulders just behind the lens, the hips nearer the wall
      N.copy(wall.N); up.copy(wall.b); side.copy(wall.t);
      const get = wall.mantle ? ease(wall.mantle.t / wall.mantle.time * 1.6 - .8) : 0;
      A.copy(lens).addScaledVector(up, -.31).addScaledVector(N, .22); Bv.copy(b.chest).addScaledVector(N, .05); at(this.chest, W.a.lerpVectors(A, Bv, get));
      A.copy(wall.C).addScaledVector(up, -.2).addScaledVector(N, .1); at(this.pelvis, W.a.lerpVectors(A, L.pelvis, get));
    } else if (sl.on) {
      sit = this.seat(sl, p, 0, W.s0); this.seat(sl, p, .5, W.s1);
      const s = ease(sl.t / .7), fwd = A.set(W.s1.x - W.s0.x, 0, W.s1.z - W.s0.z).normalize();
      side.set(-fwd.z, 0, fwd.x); W.fwd.copy(fwd);
      Bv.copy(sit).addScaledVector(fwd, -.12).addScaledVector(UP, .13); at(this.pelvis, W.a.lerpVectors(L.pelvis, Bv, s));
      Bv.copy(lens).addScaledVector(UP, -.24).addScaledVector(fwd, -.22); at(this.chest, Bv);
    } else {
      const y = p.yaw, by = p.opening?.carried ? p.opening.side * -.62 * p.opening.hold : 0;
      A.copy(L.pelvis).addScaledVector(side, by); const back = .035 + .055 * ease(-p.pitch / 1.2);   // (bent over the camcorder to look down, they stick their seat out)
      A.x += back * Math.sin(y); A.z += back * Math.cos(y); at(this.pelvis, A);
      A.copy(b.chest).addScaledVector(side, by); A.x += .055 * Math.sin(y); A.z += .055 * Math.cos(y); at(this.chest, A);
    }
    const spine = W.spine.subVectors(this.chest.p, this.pelvis.p).normalize();
    A.copy(b.head); A.x += .085 * Math.sin(b.neck.y.x); A.z += .085 * Math.cos(b.neck.y.x);
    if (b.rest) A.copy(this.chest.p).addScaledVector(spine, .22);
    at(this.skull, A);
    {
      const m = this.trunk, a = W.a.copy(this.pelvis.p).addScaledVector(spine, -.16), mid = W.b.copy(this.pelvis.p).lerp(this.chest.p, .46).addScaledVector(side, .012), end = W.c.copy(this.chest.p).addScaledVector(spine, .19);
      m.userData.tube.shape(a, mid, end, side, .8); this.upload(m);
    }

    // ---- legs and shoes
    for (const [i, g] of this.legs.entries()) {
      const f = L.feet[i], s = g.side, l = wall.limbs[2 + i], F = W.f, T = W.t;
      let slow = 0;
      A.copy(this.pelvis.p).addScaledVector(side, s * .088).addScaledVector(spine, wall.on ? -.03 : 0); g.hip.p.copy(A);
      const pole = W.pole.set(-Math.sin(f.yaw), 0, -Math.cos(f.yaw));
      if (wall.on && !wall.lower) {
        this.stand(l, wall, F, T, g.foot);
        at(g.ankle, g.foot, l.moving || !l.set ? fade : Math.min(fade, .8));
        pole.copy(N).multiplyScalar(.55).addScaledVector(side, s * .7).addScaledVector(up, .25);
        slow = 14;
      } else if (sit) {
        const k = ease(sl.t / .7), brake = sl.braking ? .07 : 0;
        this.seat(sl, p, .79 - .02 * s, W.s1); this.seat(sl, p, .95, W.s2);
        F.subVectors(W.s2, W.s1).normalize(); T.copy(UP).addScaledVector(F, -F.y).normalize();
        A.copy(W.s1).addScaledVector(side, s * (.1 + brake)).addScaledVector(UP, .1); Bv.copy(f.ankle);
        // (heels down, toes up)
        W.a.copy(F); F.addScaledVector(T, 1.5 - brake * 6).normalize(); T.addScaledVector(W.a, -1.5 + brake * 6).normalize();
        at(g.ankle, W.a.lerpVectors(Bv, A, k));
        pole.copy(UP).addScaledVector(side, s * .25); slow = 12;
      } else {
        // off the floor the toe hangs, comes up for the heel to land, and is put down flat
        const u = L.swing === f ? unit(f.age / L.period) : f.down ? 1 : .35, off = !f.down;
        const want = off ? (p.swimming ? -1.1 : u < .7 ? -.75 * Math.sin(Math.PI * unit(u / .7)) * (.35 + .65 * L.running + .3 * unit(p.speed / 2.5)) : .3 * Math.sin(Math.PI * (u - .7) / .3)) : 0;
        g.tilt += (want - g.tilt) * (1 - Math.exp(-dt * 26));
        F.set(-Math.sin(f.yaw + s * -.09), 0, -Math.cos(f.yaw + s * -.09)); T.copy(UP);
        const c = Math.cos(g.tilt), n = Math.sin(g.tilt);
        W.a.copy(F); F.multiplyScalar(c).addScaledVector(UP, n); T.multiplyScalar(c).addScaledVector(W.a, -n);
        A.copy(f.ankle); if (g.tilt < 0) A.y -= .1 * n * (off ? .5 : 1);   // (it turns over the ball of the foot)
        at(g.ankle, A);
      }
      // (standing, a knee is straight: a finger's breadth of slack in the leg would be a hand's breadth of knee)
      if (mode === 'foot' && f.down && !p.haul) {
        const slack = (THIGH + SHIN) * .9975 - g.hip.p.distanceTo(g.ankle.p);
        if (slack > 0) g.hip.p.y += Math.min(slack, .05) * (1 - ease((slack - .05) / .07));
      }
      // (a leg is only so long: a hip gives a little, a foot never does)
      A.subVectors(g.hip.p, g.ankle.p); const far = A.length(), most = THIGH + SHIN - .004;
      if (far > most) g.hip.p.copy(g.ankle.p).addScaledVector(A, most / far);
      bend(g.hip.p, g.knee, W.a.copy(g.ankle.p), THIGH, SHIN, pole.x, pole.y, pole.z);
      this.fend(g.hip.p, g.knee, g.ankle.p, THIGH, SHIN, pole, lens, .5);
      facing(Q, T, W.a.copy(F).negate());
      if (slow && !cut) g.q.slerp(Q, 1 - Math.exp(-dt * slow)); else g.q.copy(Q);
      const m = this.shoes[i];
      m.matrix.compose(g.ankle.p, g.q, s < 0 ? LEFT : ONE);
      const t = this.trousers[i], hem = W.b.set(0, .012, .008).applyQuaternion(g.q).add(g.ankle.p);
      t.userData.tube.shape(g.hip.p, g.knee, hem, side, .34); this.upload(t);
      // the shadow under it, where it is on (or near) a floor
      const S = this.shadows[i], y = f.down ? f.plant.y - .082 : p.y, h = g.ankle.p.y - .082 - y, k = !wall.on && !sl.on && !p.swimming && h < .25 && h > -.03 && p.waterDepth < .03 && p.pit.depth < .02;
      S.visible = k;
      if (k) { S.material.uniforms.uK.value = .62 * (1 - unit(h / .25)); A.set(0, 0, -.06).applyQuaternion(g.q).add(g.ankle.p); A.y = y + .004; Q.setFromAxisAngle(UP, f.yaw).multiply(FLAT); S.matrix.compose(A, Q, Bv.set(.2, .4, 1)); }
    }

    // ---- arms and hands
    for (const [i, a] of this.arms.entries()) {
      const s = a.side, l = wall.limbs[i], F = W.f, T = W.t, palm = W.palm;   // F: the way the fingers point, T: out of the back of the hand
      let pose = POSES.hold, shut = 1, quick = 16, eye = false;
      A.copy(this.chest.p).addScaledVector(side, s * .172).addScaledVector(spine, wall.on ? .06 : .075);
      a.shoulder.p.copy(A);
      const tilt = W.pole.set(0, -1, 0).addScaledVector(side, s * .55);
      if (wall.on && !wall.lower && !(wall.mantle && wall.mantle.t > .72 * wall.mantle.time)) {
        eye = true;
        pose = this.reach(l, wall, a, F, T, palm);
        shut = l.moving ? .25 + .75 * ease((l.t / l.time - .72) / .28) * 1 : 1;
        at(a.at, palm, l.moving || !l.set ? fade : Math.min(fade, .72));
        tilt.copy(up).multiplyScalar(-.75).addScaledVector(side, s * .7).addScaledVector(N, .35);
      } else {
        // on the camcorder: the right hand through its strap, the left under the lens; or out to it, or the edge
        const q = camera.quaternion, case_ = W.b.set(s * (s > 0 ? .058 : .03), s > 0 ? -.012 : -.062, s > 0 ? .1 : .07).applyQuaternion(q).add(lens);
        F.set(s > 0 ? -.12 : .25, s > 0 ? .3 : .12, -1).applyQuaternion(q); T.set(s > 0 ? 1 : -.5, s > 0 ? .25 : -1, 0).applyQuaternion(q);
        palm.copy(case_);
        const r = b.rest;
        if (r) {
          const lead = s === r.grip.lead, out = this.astray(p, r, lead), near = lead ? .17 : .16;
          if (out > 0) {
            // ahead of the lens and to one side of it, on the floor: the hand they lean on, or the one that is coming for it
            const c = Math.cos(r.yaw), n = Math.sin(r.yaw), ahead = lead ? .2 : .25;
            W.c.set(r.x + s * near * c - ahead * n, r.y + .022, r.z - s * near * n - ahead * c);
            if (p.climb) palm.set(r.x + s * .23 * c + .1 * n, r.y + .022, r.z - s * .23 * n + .1 * c);   // (from where it lay beside the case)
            palm.lerp(W.c, out); palm.y += (p.climb ? .035 : .1) * Math.sin(Math.PI * out);
            W.c.set(-n - s * .22 * c, 0, -c + s * .22 * n); F.lerp(W.c, out).normalize(); T.lerp(UP, out).normalize();
            pose = blend(W.pose, POSES.hold, POSES.flat, out); pose.fix = POSES.hold.fix.map((v, k) => v + (POSES.flat.fix[k] - v) * out);
            eye = out > .15; quick = 40;
          }
        }
        at(a.at, palm, eye ? Math.min(fade, .7) : fade);
        tilt.addScaledVector(W.a.set(Math.sin(p.yaw), 0, Math.cos(p.yaw)), .25);
      }
      facing(Q, F, T);
      if (cut) a.q.copy(Q); else a.q.slerp(Q, 1 - Math.exp(-dt * quick));
      const goal = shut < 1 ? blend(W.pose2, POSES.loose, pose, shut) : pose, k = cut ? 1 : 1 - Math.exp(-dt * 22);
      blend(a.pose, a.pose, goal, k);
      const pads = handBones(a.pose, a.bones, .6 * Math.sin(this.seed + i * 2 + (l.id % 7))), fix = pose.fix || pads;
      // (a left hand is a right one, mirrored)
      if (!a.fix) a.fix = V(...fix); else a.fix.lerp(A.set(...fix), k);
      a.wrist.copy(A.copy(a.fix)); if (s < 0) a.wrist.x *= -1;
      a.wrist.applyQuaternion(a.q).negate().add(a.at.p);
      // Out of the camcorder's sight: an arm comes into the picture from its edge, whichever way they have turned to look
      let lost = false;
      if (eye && wall.on) {
        const e = camera.projectionMatrix.elements, c = W.c.copy(a.shoulder.p).applyMatrix4(camera.matrixWorldInverse), push = .12 - Math.min(0, c.z) / e[0] - s * c.x;
        if (c.z < .06 && push > 0 && c.y > c.z / e[5] - .14) { const k = unit((.06 - c.z) / .12) * push; lost = k > .42; a.shoulder.p.addScaledVector(W.a.set(s, 0, 0).applyQuaternion(camera.quaternion), k); }
      }
      // the shoulder goes with a long reach
      A.subVectors(a.wrist, a.shoulder.p); const far = A.length(), most = UPPER + FORE - .012;
      if (far > most) a.shoulder.p.addScaledVector(A, (far - most) / far);
      bend(a.shoulder.p, a.elbow, W.a.copy(a.wrist), UPPER, FORE, tilt.x, tilt.y, tilt.z);
      if (eye) this.fend(a.shoulder.p, a.elbow, a.wrist, UPPER, FORE, tilt, lens, .3);
      const m = this.hands[i]; m.matrix.compose(a.wrist, a.q, s < 0 ? LEFT : ONE);
      const t = this.sleeves[i], cuff = W.b.subVectors(a.wrist, a.elbow).normalize().multiplyScalar(.012).add(a.wrist);
      t.userData.tube.shape(a.shoulder.p, a.elbow, cuff, side, .3); this.upload(t);
      m.layers.mask = t.layers.mask = (eye && !lost ? EYE : 0) | MIRROR;
    }
    Q.setFromAxisAngle(UP, b.neck.y.x).multiply(Q2.setFromAxisAngle(A.set(1, 0, 0), .6 * b.neck.x.x)); this.head.matrix.compose(this.skull.p, Q, ONE);
    this.case.matrix.compose(lens, camera.quaternion, ONE);

    // ---- what the lens may see of them: their trunk only by looking down it; nothing under balls, nor in a hand by the hip
    const buried = p.pit.under, below = !buried && !p.opening?.carried;
    this.trunk.layers.mask = (below && !wall.mantle && !b.rest ? EYE : 0) | MIRROR;
    for (const m of [...this.shoes, ...this.trousers]) m.layers.mask = (buried || (b.rest && !p.opening?.carried) ? 0 : EYE) | MIRROR;

    // ---- wet through, and drying out
    if (p.waterDepth > .02) this.soak = Math.max(this.soak * Math.exp(-dt / 50), Math.min(1.9, p.waterDepth)), this.damp = 1; else this.damp = (this.damp || 0) * Math.exp(-dt / 45);
    U.uWet.value.set(this.damp || 0, p.y + this.soak);
    U.uPool.value = p.waterDepth > 0 ? p.waterLevel : -1e4;
    // (hanging under something and looking out from it, they look past themselves: where they would land has to be seen)
const past = wall.on && !wall.mantle && wall.N.y < -.15 && camera.getWorldDirection(A).dot(wall.N) > (this.past ? .45 : .6);
    this.past = past; U.uThin.value = clamp(U.uThin.value + (past ? dt : -dt) / .18, 0, 1);
    U.uLens.value.copy(lens); U.uGlowLamp.value = glow;
    this.light(dt, p);
  }
  // A knee drawn up, or an elbow, that comes within r of the lens is held out of its way
  fend(from, joint, to, a, b, pole, lens, r) {
    const d = joint.distanceTo(lens);
    if (d >= r) return;
    pole.normalize().lerp(X.subVectors(joint, lens).normalize(), .4 + .6 * unit((r - d) / (.5 * r)));
    bend(from, joint, D.copy(to), a, b, pole.x, pole.y, pole.z);
  }
  upload(m) { const g = m.geometry.attributes; g.position.needsUpdate = g.normal.needsUpdate = true; }

  // `d` metres on down the slide from where they sit, as far up the outside of the bend as they are thrown
  seat(sl, p, d, out) {
    const q = sl.point(sl.s + d), r = Math.max(.3, sl.on.r - .1), w = Math.sin(sl.swing) * r;
    const len = (sl.on.pts.length / 3 - 1) * .3, past = Math.max(0, sl.s + d - len);
    return out.set(q.x + q.sx * w + q.tx * past, q.y + (1 - Math.cos(sl.swing)) * r + q.ty * past, q.z + q.sz * w + q.tz * past);
  }
  // A shoe on a hold (its toe), on a rung (the ball of it), pressed on bare wall, or on top of something.
  // F: the way it points, T: up out of it; at: where the ankle is
  stand(l, wall, F, T, at) {
    const { b } = wall, n = W.n.copy(l.n.x || l.n.y || l.n.z ? l.n : wall.N);
    if (wall.mantle) { F.copy(wall.N).negate().addScaledVector(UP, -.5).normalize(); T.copy(UP); at.copy(l.at).addScaledVector(UP, .09); return; }
    if (wall.rail) { F.copy(n).negate(); T.copy(b); at.copy(l.at).addScaledVector(n, .1).addScaledVector(b, .1); return; }
    if (n.y > WALK_NY) { F.copy(wall.N).negate(); F.addScaledVector(n, -F.dot(n)).normalize(); T.copy(n); at.copy(l.at).addScaledVector(n, .085).addScaledVector(F, -.1); return; }
    const on = l.moving ? l.tid : l.id;
    if (on) {   // the toe over the top of it, the heel a little low
      F.copy(n).negate().addScaledVector(b, .16).normalize(); T.copy(b).addScaledVector(n, .16).normalize();
      at.copy(l.at).addScaledVector(n, .175 - l.d + .03).addScaledVector(b, l.h * .8 + .045);
    } else {    // flat against the wall, on the ball of the foot
      F.copy(b).multiplyScalar(.8).addScaledVector(n, -.6).normalize(); T.copy(n).multiplyScalar(.8).addScaledVector(b, .6).normalize();
      at.copy(l.at).addScaledVector(T, .083).addScaledVector(F, -.12);
    }
  }
  // A hand on a hold: over the top of it, by the pads of the fingers; round a rung; flat on bare wall or an edge.
  reach(l, wall, a, F, T, at) {
    const { b, t } = wall, n = W.n.copy(l.n.x || l.n.y || l.n.z ? l.n : wall.N), on = l.moving ? l.tid : l.id;
    if (wall.mantle) { F.copy(wall.N).negate().addScaledVector(t, -a.side * .25); F.y = 0; F.normalize(); T.copy(UP); at.copy(l.at).addScaledVector(UP, .021); return POSES.flat; }
    if (l.away > 0 || (!l.set && !l.moving)) { F.copy(b).negate().addScaledVector(wall.N, -.3).normalize(); T.copy(t).multiplyScalar(a.side); at.copy(l.at); return POSES.loose; }
    // up the wall, and half the way the arm comes from
    F.subVectors(l.at, a.shoulder.p); F.addScaledVector(n, -F.dot(n)); if (F.lengthSq() > 1e-4) F.normalize();
    F.multiplyScalar(.6).addScaledVector(b, .75); F.addScaledVector(n, -F.dot(n)).normalize();
    T.copy(n);
    if (wall.rail) { at.copy(l.at); F.copy(b); return POSES.bar; }
    if (!on) { if (n.y > .5) F.copy(wall.N).negate().addScaledVector(n, wall.N.x * n.x + wall.N.y * n.y + wall.N.z * n.z).normalize(); at.copy(l.at).addScaledVector(n, .012); return POSES.flat; }
    at.copy(l.at).addScaledVector(F, l.h * .82).addScaledVector(n, Math.min(.012, .02 - l.d * .3));
    return POSES.hook;
  }
  // Is a hand out in front of the camcorder while that lies on the floor? 0..1. At the edge of a pool, the one that lets go
  // last is put down ahead to haul on; at the beginning of a tape, the first hand feels for it.
  astray(p, r, lead) {
    const g = r.grip;
    if (p.climb) return lead ? 0 : ease((r.t - .52) / .24) * (1 - ease((r.t - g.at - g.lag + .22) / .2));
    if (r.carried || !lead) return 0;
    return ease((r.t - g.at + .5) / .24) * (1 - ease((r.t - g.at + .17) / .17));
  }
  // The glass they are looking into (reflection.js), for their own lamp to come back off; null: none
  mirrored(plane, lamp, dir) {
    const B = this.shared.uBack.value;
    if (!plane || !(lamp.w > 0)) { B.w = 0; return; }
    const d = 2 * (plane.normal.x * lamp.x + plane.normal.y * lamp.y + plane.normal.z * lamp.z + plane.constant);
    B.set(lamp.x - d * plane.normal.x, lamp.y - d * plane.normal.y, lamp.z - d * plane.normal.z, .32 * lamp.w);
    this.shared.uBackDir.value.copy(dir).addScaledVector(plane.normal, -2 * dir.dot(plane.normal));
  }
}
const D0 = V(), Q2 = new THREE.Quaternion(), FLAT = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -Math.PI / 2);
const W = { pose: { f: [0, 0, 0], t: [0, 0, 0], spread: 0 }, pose2: { f: [0, 0, 0], t: [0, 0, 0], spread: 0 } };
for (const k of ['N', 'up', 'side', 'spine', 'fwd', 'a', 'b', 'c', 'n', 'f', 't', 'pole', 'palm', 's0', 's1', 's2']) W[k] = V();
