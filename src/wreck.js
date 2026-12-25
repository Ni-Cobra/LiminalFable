// Draws the aircraft that comes apart (fuselage.js): one mesh of boxes, in a scene of its own with nothing round it but white. Nothing in it is
// simulated. A group's six rows of numbers say when it went, on what joint, how hard and which way, and the vertex shader puts it
// where it must be by now. Its light is the cabin's lamps, and the white wherever that gets in (`uOpen`: how much, left,
// right, above and below, for every metre of it). The iris of the camcorder (tape.js) does the rest.
import * as THREE from 'three';
import { build, Breakup, cuts, SLOTS, ACROSS, LENGTH } from './fuselage.js';

const FLOATS = 15, WHITE = 1.6;   // (how bright it is outside)
const linear = (c) => [c >> 16 & 255, c >> 8 & 255, c & 255].map((v) => (v / 255) ** 2.2);

const VERTEX = /* glsl */ `
  attribute vec3 aAt, aSize; attribute vec4 aTurn, aLook; attribute float aGroup;
  uniform highp sampler2D uMotion; uniform float uT, uShake, uPower; uniform vec4 uOpen[${SLOTS + 1}]; uniform vec2 uEnds; uniform vec3 uFrom, uEye;
  varying vec3 vRest, vFace, vN, vLight, vP, vW; varying vec4 vLook; varying vec2 vGone; varying vec3 vSize; varying float vOut;
  vec3 turn(vec4 q, vec3 p){ vec3 t = 2. * cross(q.xyz, p); return p + q.w * t + cross(q.xyz, t); }
  // round an axis, by its length
  vec3 about(vec3 v, vec3 p){ float a = length(v); if (a < 1e-5) return p; v /= a; float c = cos(a); return p * c + cross(v, p) * sin(a) + v * dot(v, p) * (1. - c); }
  void main(){
    int g = int(aGroup + .5); ivec2 at = ivec2(g % ${ACROSS}, (g / ${ACROSS}) * 6);
    vec4 centre = texelFetch(uMotion, at, 0), joint = texelFetch(uMotion, at + ivec2(0, 1), 0), hinge = texelFetch(uMotion, at + ivec2(0, 2), 0);
    vec4 spin = texelFetch(uMotion, at + ivec2(0, 3), 0), clear = texelFetch(uMotion, at + ivec2(0, 4), 0), loose = texelFetch(uMotion, at + ivec2(0, 5), 0);
    vP = position * aSize; vSize = aSize; vLook = aLook;
    vec3 p = aAt + turn(aTurn, vP), n = turn(aTurn, normal);
    vRest = p + uFrom; vFace = n;
    float a = uT - joint.w, f = 0.;
    // everything rattles in its fixings, and what is about to go a good deal more
    float play = loose.z * (.0028 * uShake + .016 * smoothstep(-.75, 0., a) * step(a, 0.));
    vec3 shiver = sin(uT * vec3(83., 97., 71.) * (.8 + .4 * loose.w) + loose.w * vec3(40., 71., 93.));
    p = joint.xyz + about(shiver * play, p - joint.xyz) + shiver.yzx * play * .35;
    vec3 rest = p;
    if (a > 0.) {
      float k = min(1., a / hinge.w); vec3 w = hinge.xyz * k * k;
      p = joint.xyz + about(w, p - joint.xyz); n = about(w, n);
      vec3 c = joint.xyz + about(w, centre.xyz - joint.xyz);
      f = max(0., a - hinge.w);
      w = spin.xyz * f * f / (f + .3); p = c + about(w, p - c); n = about(w, n);
      vec3 go = vec3(clear.xy * f + clear.zw * (1. - exp(-3.2 * f)), spin.w * f * f * f / (f * f + loose.x * loose.x));
      go.y -= .9 * f * f;
      // nobody is ever hit: it goes round the lens
      vec3 by = c + go - uEye; float side = length(by.xy), room = centre.w + .7, z = by.z / (1.6 + room);
      go.xy += max(0., room - side) * exp(-z * z) * min(1., 5. * f) * (side > .04 ? by.xy / side : vec2(0., 1.));
      p += go;
    }
    // ---- light. The white: by what is open beside it, and which way it faces
    float s = p.z < 3. ? p.z : p.z < 3.5 ? 2. * p.z - 3. : p.z < ${(LENGTH - .5).toFixed(1)} ? p.z + .5 : 2. * p.z - ${(LENGTH - 1).toFixed(1)};
    s = clamp(s, 0., ${(SLOTS - .001).toFixed(3)});
    int i = int(s); vec4 o = mix(uOpen[i], uOpen[i + 1], fract(s));
    float day = o.x * (.2 + .8 * max(0., -n.x)) / (1. + .22 * max(0., p.x + 2.3)) + o.y * (.2 + .8 * max(0., n.x)) / (1. + .22 * max(0., 2.3 - p.x))
      + o.z * (.2 + .8 * max(0., n.y)) / (1. + .2 * max(0., 2.4 - p.y)) + o.w * (.14 + .6 * max(0., -n.y))
      + uEnds.x * exp(-p.z / 4.5) * (.2 + .8 * max(0., -n.z)) + uEnds.y * exp((p.z - ${LENGTH.toFixed(1)}) / 4.5) * (.2 + .8 * max(0., n.z));
    // (what flies about inside is lit as the inside is, until it is out or there is none)
    float clearOf = max(max(smoothstep(2.5, 3., abs(p.x)), smoothstep(2.9, 3.4, p.y)), max(1. - smoothstep(-1.7, -1.3, p.y), step(${LENGTH.toFixed(1)}, p.z)));
    float out1 = smoothstep(.02, .5, f) * max(clearOf, clamp(o.x + o.y + o.z + o.w, 0., 1.));
    vOut = dot(vFace.xy, aAt.xy - vec2(0., .85)) > 0. ? 1. : 0.;
    if (aLook.w > 5.5 && aLook.w < 6.5 && vOut > .5) out1 = 1.;   // (the outside of the skin)
    day = mix(1.15 * day, .82 + .3 * n.y, out1);
    // the lamps: along the ceiling, and under the lockers
    float lamps = uPower * (1. - out1) * (.1 + .19 * max(0., n.y) + .07 * max(0., 1. - abs(n.y)) + .06 * smoothstep(.9, 1.8, p.y) * (1. - abs(n.y)));
    vLight = vec3(1.) * day + vec3(1.02, 1.03, 1.) * lamps;
    vGone = vec2(f, loose.y < 1e5 ? clamp((uT - loose.y) / .16, 0., 1.) : 0.);
    vN = n; vW = p;
    gl_Position = projectionMatrix * viewMatrix * vec4(p + uFrom, 1.);
  }`;
const FRAGMENT = /* glsl */ `
  precision highp float; precision highp sampler2DArray;
  uniform sampler2DArray uTex; uniform vec2 uScale[24]; uniform float uPower, uVeil; uniform vec3 uEye;
  varying vec3 vRest, vFace, vN, vLight, vP, vW; varying vec4 vLook; varying vec2 vGone; varying vec3 vSize; varying float vOut;
  float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
  void main(){
    vec3 N = normalize(vN), to = uEye - vW; float dist = length(to); vec3 V = to / max(dist, .001);
    float mat = floor(vLook.w + .5); vec3 F = abs(vFace), alb = vLook.rgb, glow = vec3(0.); float gloss = .02;
    vec2 uv = F.y > .6 ? vRest.xz : F.x > .6 ? vRest.zy : vRest.xy;
    if (mat >= 100.) {
      int li = int(mat) - 100;
      if (li == 1 && vFace.y < .5) { alb = vec3(.2,.2,.19) * (.8 + .4 * vn(uv * 30.)); }   // (honeycomb board, under its carpet)
      else {
        alb = texture(uTex, vec3(uv * uScale[li], float(li))).rgb;
        if (li == 15) { glow = vFace.y < -.5 ? alb * 2.6 * uPower * (1. - step(.001, vGone.x)) : vec3(0.); alb *= .7; }
        else alb *= .9 + .1 * vn(uv * 1.9 + 3.1);
      }
    } else if (mat == 9.) {
      if (F.x > .6) {
        alb = texture(uTex, vec3(uv * uScale[22], 22.)).rgb * (.9 + .1 * vn(uv * 1.9 + 3.1));
        vec2 q = vec2(abs(fract(vRest.z) - .5), abs(vRest.y - 1.12)); float d = length(max(q - vec2(.055, .11), 0.));
        float edge = .925 + .39 * vGone.y;
        if (vGone.y > 0. && d < .085 && vRest.y < edge) { if (vGone.x > 0.) discard; glow = vec3(${WHITE.toFixed(2)}); alb = vec3(0.); }
        else if (vGone.y > 0. && d < .115 && d >= .085) glow = alb * .55 * vGone.y;   // (it is on the edge of the frame before it is on anything else)
      } else alb = vec3(.36, .36, .34);
    } else if (mat == 6.) {
      float rivet = smoothstep(.0085, .005, length(vec2(abs(abs(vP.x) - vSize.x * .5 + .035), (fract(vP.z * 16.) - .5) / 16.)));
      if (vOut < .5) alb = vec3(.27, .32, .13);   // (primed on the inside, and never painted)
      alb = alb * (.86 + .2 * vn(uv * 3.)) * (1. - .35 * rivet); gloss = .08 * vOut;
    } else if (mat == 7.) {
      float rivet = smoothstep(.009, .005, length((fract(vP.xz * 14.) - .5) / 14.));
      alb = alb * (.8 + .3 * vn(uv * 9.)) * (1. - .4 * rivet); gloss = .05;
    } else if (mat == 8.) {   // glass wool, quilted into foil gone yellow
      vec2 q = abs(fract(vP.yz * 3.) - .5); alb *= (.62 + .6 * smoothstep(.5, .36, max(q.x, q.y))) * (.75 + .5 * vn(vP.yz * 23.)); gloss = .12;
    } else if (mat == 4.) { glow = alb * 1.5 * uPower * (1. - step(.001, vGone.x)); alb *= .6; }
    else if (mat == 3.) alb *= .72 + .5 * vn((vP.xy + vP.z) * 180.);
    else if (mat == 2.) gloss = .14;
    vec3 col = vLight * (alb + gloss * (.3 + pow(max(0., reflect(-V, N).y), 6.) + pow(1. - max(0., dot(N, V)), 4.))) + glow;
    // out there it is only white, and what is far enough off is part of it; in the end so is everything
    col = mix(vec3(${WHITE.toFixed(2)}), col, exp(-pow(dist / uVeil, 2.)));
    gl_FragColor = vec4(col, 1.);
  }`;

export class Wreck {
  constructor(uniforms) {
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(WHITE, WHITE, WHITE);
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERTEX, fragmentShader: FRAGMENT,
      uniforms: {
        uTex: uniforms.uTex, uScale: uniforms.uScale, uMotion: { value: null }, uT: { value: 0 }, uShake: { value: 0 }, uPower: { value: 1 }, uVeil: { value: 400 },
        uOpen: { value: new Float32Array((SLOTS + 1) * 4) }, uEnds: { value: new THREE.Vector2() }, uFrom: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3() },
      },
    });
    this.mesh = null; this.key = null;
  }
  // The one that is at (x, z): the middle of its aisle, the inside of its door
  make(seed, x, z) {
    const key = seed + ',' + x + ',' + z;
    if (this.key === key) return;
    this.drop(); this.key = key;
    const craft = build(seed), n = craft.parts.length, data = new Float32Array(n * FLOATS), g = new THREE.InstancedBufferGeometry(), die = new THREE.BoxGeometry();
    craft.parts.forEach((p, k) => data.set([p.x, p.y, p.z, p.w, p.h, p.d, ...p.q, ...(p.mat >= 100 || p.mat === 9 ? [1, 1, 1] : linear(p.color)), p.mat, p.g], k * FLOATS));
    g.setAttribute('position', die.attributes.position); g.setAttribute('normal', die.attributes.normal); g.setIndex(die.index);
    const all = new THREE.InstancedInterleavedBuffer(data, FLOATS); let o = 0;
    for (const [name, size] of [['aAt', 3], ['aSize', 3], ['aTurn', 4], ['aLook', 4], ['aGroup', 1]]) { g.setAttribute(name, new THREE.InterleavedBufferAttribute(all, size, o)); o += size; }
    g.instanceCount = n;
    this.order = new Breakup(craft);
    this.texture = new THREE.DataTexture(this.order.motion, ACROSS, this.order.high, THREE.RGBAFormat, THREE.FloatType); this.texture.needsUpdate = true;
    this.mesh = new THREE.Mesh(g, this.material); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false;
    this.scene.add(this.mesh);
    this.x = x; this.z = z;
    const u = this.material.uniforms; u.uMotion.value = this.texture; u.uFrom.value.set(x, 0, z); u.uOpen.value = this.order.open;
  }
  craftZ(g) { return [cuts[g.slot], cuts[g.slot + 1]]; }
  drop() { if (!this.mesh) return; this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.texture.dispose(); this.mesh = this.order = this.key = null; }
  // t: seconds since the door; eye: where the lens is (world)
  update(t, dt, p, { shake, power, veil }) {
    const u = this.material.uniforms, o = this.order;
    o.update(t, dt, { x: p.x - this.x, z: p.z - this.z, look: -Math.cos(p.yaw) });
    if (o.dirty) { this.texture.needsUpdate = true; o.dirty = false; }
    u.uT.value = t; u.uShake.value = shake; u.uPower.value = power; u.uVeil.value = veil; u.uEnds.value.set(...o.ends); u.uEye.value.set(p.x - this.x, p.eyeY(), p.z - this.z);
  }
}
