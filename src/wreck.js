// Draws the aircraft (fuselage.js): one mesh of boxes, lit by nothing but its own lamps and the white. From the moment they are near the gate it
// stands in the level, whole; when the lights blink it is taken into a scene of its own with nothing round it but white (`leave`), and the very
// same shader goes on drawing it, so that nothing of it is seen to change. Nothing in it is simulated. A group's six rows of numbers say when
// it went, on what joint, how hard and which way, and the vertex shader puts it where it must be by now. Its light is the cabin's lamps (worked out
// where it falls, along the aisle and under the lockers), and the white wherever that gets in (`uOpen`: how much, left, right, above and below,
// all along it). The iris of the camcorder (tape.js) does the rest.
// The last metres of the bridge that are becoming the aircraft (`buildBridge`) are boxes of the same kind, a second mesh, that never moves and
// stays behind with the airport.
import * as THREE from 'three';
import { build, buildBridge, Breakup, cuts, ACROSS, LENGTH, OPEN, FRONT, PITCH, AFT, DOOR, HINGE, WINDOW, BRIDGE, SKIN, PANEL, SOFT, HOLE, LOCKER, SIGN, GLAZE } from './fuselage.js';

const FLOATS = 15, WHITE = 1.6;   // (how bright it is outside)
const linear = (c) => [c >> 16 & 255, c >> 8 & 255, c & 255].map((v) => (v / 255) ** 2.2);
const n = (v) => v.toFixed(3);

const VERTEX = /* glsl */ `
  attribute vec3 aAt, aSize; attribute vec4 aTurn, aLook; attribute float aGroup;
  uniform highp sampler2D uMotion; uniform float uT, uShake, uDoor, uHung; uniform vec4 uOpen[${OPEN + 1}];
  varying vec3 vRest, vP, vSize, vAx, vAy, vAz, vLocalN, vW; varying vec4 vLook, vOpen, vFace; varying vec2 vGone;
  vec3 turn(vec4 q, vec3 p){ vec3 t = 2. * cross(q.xyz, p); return p + q.w * t + cross(q.xyz, t); }
  // round an axis, by its length
  vec3 about(vec3 v, vec3 p){ float a = length(v); if (a < 1e-5) return p; v /= a; float c = cos(a); return p * c + cross(v, p) * sin(a) + v * dot(v, p) * (1. - c); }
  void main(){
    vP = position * aSize; vSize = aSize; vLook = aLook; vLocalN = normal;
    vec3 p = aAt + turn(aTurn, vP);
    vAx = turn(aTurn, vec3(1., 0., 0.)); vAy = turn(aTurn, vec3(0., 1., 0.)); vAz = turn(aTurn, vec3(0., 0., 1.));
    vRest = p; vFace = vec4(turn(aTurn, normal), 0.);
    vFace.w = dot(vFace.xy, aAt.xy - vec2(0., 1.1)) > 0. ? 1. : 0.;   // (does it face out of the aircraft)
    vGone = vec2(0.); vOpen = vec4(0.);
  #ifndef BRIDGE
    int g = int(aGroup + .5); ivec2 at = ivec2(g % ${ACROSS}, (g / ${ACROSS}) * 6);
    vec4 centre = texelFetch(uMotion, at, 0), joint = texelFetch(uMotion, at + ivec2(0, 1), 0), hinge = texelFetch(uMotion, at + ivec2(0, 2), 0);
    vec4 spin = texelFetch(uMotion, at + ivec2(0, 3), 0), clear = texelFetch(uMotion, at + ivec2(0, 4), 0), loose = texelFetch(uMotion, at + ivec2(0, 5), 0);
    // the door swings on its hinge, from where it stands open against the outside into its frame
    if (uDoor > 0. && float(g) == uHung) {
      vec3 w = vec3(0., -uDoor, 0.), h = vec3(${n(HINGE[0])}, 0., ${n(HINGE[1])});
      p = h + about(w, p - h); vAx = about(w, vAx); vAy = about(w, vAy); vAz = about(w, vAz);
    }
    float a = uT - joint.w, f = 0.;
    // everything rattles in its fixings, and what is about to go a good deal more
    float play = loose.z * (.0028 * uShake + .016 * smoothstep(-.75, 0., a) * step(a, 0.));
    if (play > 0.) {
      vec3 shiver = sin(uT * vec3(83., 97., 71.) * (.8 + .4 * loose.w) + loose.w * vec3(40., 71., 93.));
      p = joint.xyz + about(shiver * play, p - joint.xyz) + shiver.yzx * play * .35;
    }
    if (a > 0.) {
      float k = min(1., a / hinge.w); vec3 w = hinge.xyz * k * k;
      p = joint.xyz + about(w, p - joint.xyz); vAx = about(w, vAx); vAy = about(w, vAy); vAz = about(w, vAz);
      vec3 c = joint.xyz + about(w, centre.xyz - joint.xyz);
      f = max(0., a - hinge.w);
      w = spin.xyz * f * f / (f + .3); p = c + about(w, p - c); vAx = about(w, vAx); vAy = about(w, vAy); vAz = about(w, vAz);
      vec3 go = vec3(clear.xy * f + clear.zw * (1. - exp(-3.2 * f)), spin.w * f * f * f / (f * f + loose.x * loose.x));
      go.y -= .9 * f * f;
      // nobody is ever hit: it goes round the lens
      vec3 by = c + go - uEye; float side = length(by.xy), room = centre.w + .7, z = by.z / (1.6 + room);
      go.xy += max(0., room - side) * exp(-z * z) * min(1., 5. * f) * (side > .04 ? by.xy / side : vec2(0., 1.));
      p += go;
    }
    float s = clamp(p.z * ${n(OPEN / LENGTH)}, 0., ${n(OPEN - .001)});
    int i = int(s); vOpen = mix(uOpen[i], uOpen[i + 1], fract(s));
    vGone = vec2(f, loose.y < 1e5 ? clamp((uT - loose.y) / .16, 0., 1.) : 0.);
  #endif
    vW = p;
    gl_Position = projectionMatrix * viewMatrix * vec4(p + uFrom, 1.);
  }`;
const FRAGMENT = /* glsl */ `
  precision highp float; precision highp sampler2DArray;
  uniform sampler2DArray uTex; uniform vec2 uScale[24]; uniform float uPower, uVeil, uDay; uniform vec2 uEnds;
  varying vec3 vRest, vP, vSize, vAx, vAy, vAz, vLocalN, vW; varying vec4 vLook, vOpen, vFace; varying vec2 vGone;
  float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
  // how far outside a rectangle with round corners (negative: inside)
  float rr(vec2 p, vec2 half_, float r){ vec2 q = abs(p) - half_ + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
  // a lamp that runs along the aisle, at at, as it falls on what is at p and faces n (both across it)
  float strip(vec2 at, vec2 p, vec2 n, float soft){ vec2 d = at - p; float r2 = dot(d, d); return max(0., dot(n, d) * inversesqrt(r2 + .001) * .62 + .38) / (soft + r2); }
  void main(){
    float kind = floor(vLook.w + .0005), rad = max(0., vLook.w - kind);
    vec3 nl = vLocalN, half_ = vSize * .5;
    // rounded corners: cut off in the plane of its two longer sides; a soft thing is round in every way
    if (rad > .001) {
      vec2 q, h;
      if (vSize.x <= vSize.y && vSize.x <= vSize.z) { q = vP.yz; h = half_.yz; } else if (vSize.y <= vSize.z) { q = vP.xz; h = half_.xz; } else { q = vP.xy; h = half_.xy; }
      if (rr(q, h, min(rad, min(h.x, h.y))) > .0005) discard;
      if (kind == ${n(SOFT)} || kind == 3.) {
        float r3 = min(rad, min(half_.x, min(half_.y, half_.z)));
        vec3 c = clamp(vP, r3 - half_, half_ - r3), d = vP - c;
        if (dot(d, d) > 1e-8) nl = normalize(mix(nl, normalize(d), .8));
      }
    }
    vec3 N = normalize(vAx * nl.x + vAy * nl.y + vAz * nl.z), to = uEye - vW; float dist = length(to); vec3 V = to / max(dist, .001);
    vec3 F = abs(vFace.xyz), alb = vLook.rgb, glow = vec3(0.); float gloss = .015, inside = 1. - vFace.w, white = 0.;
    vec2 uv = F.y > .6 ? vRest.xz : F.x > .6 ? vRest.zy : vRest.xy;
    vec3 aP = vP / max(half_, vec3(.001));
    if (kind >= 100.) {
      int li = int(kind) - 100;
      if (li == 1 && vFace.y < .5) { alb = vec3(.2,.2,.19) * (.8 + .4 * vn(uv * 30.)); }   // (honeycomb board, under its carpet)
      else {
        alb = texture(uTex, vec3(uv * uScale[li], float(li))).rgb;
        alb *= .9 + .1 * vn(uv * 1.9 + 3.1);
        if (li == 1) alb *= .75;
      }
    } else if (kind == ${n(PANEL)} || kind == ${n(GLAZE)}) {
      alb *= .95 + .05 * vn(uv * 2.3);
      // one window to a row, its blind down
      float along = kind == ${n(PANEL)} ? mod(vRest.z - ${n(FRONT)}, ${n(PITCH)}) - ${n(WINDOW.at)} : mod(vRest.x + .13, ${n(PITCH)}) - .4;
      bool face = kind == ${n(PANEL)} ? inside > .5 && F.x > .8 : F.z > .8;
      if (face) {
        vec2 q = vec2(along, vRest.y - ${n(WINDOW.y)}), h = vec2(${n(WINDOW.w / 2)}, ${n(WINDOW.h / 2)});
        float d = rr(q, h, ${n(WINDOW.r)}), up = smoothstep(-.12, .2, q.y);
        float edge = -h.y + vGone.y * ${n(WINDOW.h * 1.04)};
        if (d < 0.) {
          if (vGone.y > 0. && q.y < edge) { if (vGone.x > 0.) discard; white = 1.; }
          else {
            float low = q.y - vGone.y * ${n(WINDOW.h * 1.04)};
            alb *= .92 + .1 * smoothstep(-.03, 0., d) * (1. - up) - .3 * smoothstep(-.05, 0., d) * up;
            alb *= 1. - .5 * step(abs(low + .13), .007) * step(abs(q.x), .032);   // (where a finger pulls it)
            alb *= 1. - .25 * step(abs(low + .145), .002) * step(abs(q.x), h.x);
            alb *= 1. - .5 * smoothstep(-.006, 0., d);
          }
        } else if (d < .03) {   // the depth of the wall round it
          alb *= mix(1.08, .62, up) * (.92 + .08 * smoothstep(.0, .03, d));
          if (vGone.y > 0.) glow = vec3(.6) * vGone.y * (1. - d / .03) * step(q.y, edge + .04);
        } else {
          alb *= 1. - .22 * (1. - smoothstep(.0, .007, abs(d - .033)));
          alb *= 1. - .1 * (1. - smoothstep(.0, .006, abs(rr(q, h + .065, ${n(WINDOW.r + .05)}))));
        }
      }
    } else if (kind == ${n(SKIN)}) {
      float rivet = smoothstep(.0085, .005, length(vec2(abs(abs(vP.x) - vSize.x * .5 + .035), (fract(vP.z * 16.) - .5) / 16.)));
      if (vFace.w < .5) alb = vec3(.27, .32, .13);   // (primed on the inside, and never painted)
      alb = alb * (.86 + .2 * vn(uv * 3.)) * (1. - .35 * rivet); gloss = .08 * vFace.w;
    } else if (kind == 7.) {
      float rivet = smoothstep(.009, .005, length((fract(vP.xz * 14.) - .5) / 14.));
      alb = alb * (.8 + .3 * vn(uv * 9.)) * (1. - .4 * rivet); gloss = .05;
    } else if (kind == 8.) {   // glass wool, quilted into foil gone yellow
      vec2 q = abs(fract(vP.yz * 3.) - .5); alb *= (.62 + .6 * smoothstep(.5, .36, max(q.x, q.y))) * (.75 + .5 * vn(vP.yz * 23.)); gloss = .12;
    } else if (kind == ${n(HOLE)}) {   // the lining, or the skin, with the hole of the door in it
      float d = rr(vec2(vRest.z - ${n(DOOR.z)}, vRest.y - ${n((DOOR.h - .4) / 2)}), vec2(${n(DOOR.w / 2)}, ${n((DOOR.h + .4) / 2)}), ${n(DOOR.r)});
      if (d < 0.) discard;
      alb *= (.95 + .05 * vn(uv * 2.3)) * (1. - .2 * (1. - smoothstep(.06, .07, d)) * step(.05, d));
      if (vFace.w > .5) alb = vec3(.62, .63, .62) * (.9 + .1 * vn(uv * 3.));
    } else if (kind == ${n(LOCKER)}) {
      alb *= .96 + .04 * vn(uv * 2.3);
      if (abs(vLocalN.y) > .5) {
        float d = rr(vP.xz, half_.xz - .009, .065);
        alb *= 1. - .55 * smoothstep(-.001, .003, d);
        alb *= 1. + .09 * smoothstep(-.03, -.004, d) * step(d, -.004) * sign(vP.x);
        alb *= .9 + .12 * smoothstep(-half_.x, half_.x, vP.x);
        gloss = .05;
      }
    } else if (kind == ${n(SIGN)}) {   // a way out, as an arrow and a doorway: nothing to read
      vec2 q = vSize.x < vSize.z ? vec2(aP.z, aP.y) : vec2(aP.x, aP.y);
      float arrow = max(step(abs(q.y), .16) * step(-.72, q.x) * step(q.x, -.05), step(-.05, q.x) * step(abs(q.y), (.45 - q.x) * 1.15));
      float frame = step(.55, q.x) * step(q.x, .76) * step(abs(q.y), .66) * (1. - step(.6, q.x) * step(q.x, .71) * step(abs(q.y), .5));
      glow = mix(vec3(.03, .3, .11), vec3(.7, 1., .8), max(arrow, frame)) * .8; alb = vec3(0.);
    } else if (kind == 4.) {
      // (what is green along the floor is for when the rest is gone)
      float spare = step(alb.r * 1.2, alb.g);
      glow = alb * mix((alb.r > .6 ? 1.5 : 2.2) * uPower, .14 + .5 * (1. - uPower), spare) * (1. - step(.001, vGone.x)); alb *= .55;
    }
    else if (kind == 3.) alb *= .76 + .44 * vn((vP.xy + vP.z) * 190.) ;
    else if (kind == ${n(SOFT)}) { alb *= .9 + .2 * vn((vP.xy + vP.z) * 150.); }
    else if (kind == 2.) { gloss = .12; alb *= .93 + .1 * vn(uv * vec2(3., 40.)); }
    else alb *= .96 + .06 * vn(uv * 5.);
  #ifdef BRIDGE
    vec2 across = vec2(vRest.z - ${n((BRIDGE.z0 + BRIDGE.z1) / 2)}, vW.y), na = vec2(N.z, N.y);
    float lamps = .12 + .09 * (strip(vec2(.66, 2.3), across, na, .7) + strip(vec2(-.66, 2.3), across, na, .7)) + .03 * abs(N.x);
    lamps *= .75 + .25 * smoothstep(0., .9, vW.y);
    float day = 0.;
    vec3 light = vec3(1., 1.01, .98) * lamps;
  #else
    // ---- light. What has been torn loose and is out, or has nothing round it any more, is in the white
    float clearOf = max(max(smoothstep(2.4, 3., abs(vW.x)), smoothstep(2.9, 3.4, vW.y)), max(1. - smoothstep(-1.5, -1.2, vW.y), step(${n(LENGTH + .2)}, vW.z)));
    float loose_ = smoothstep(.02, .5, vGone.x);
    float out1 = loose_ * max(clearOf, clamp(vOpen.x + vOpen.y + vOpen.z + vOpen.w, 0., 1.));
    bool hull = vFace.w > .5 && (kind == ${n(SKIN)} || abs(vRest.x) > 1.99);
    if (hull) out1 = 1.;
    // the white: by what is open beside it, and which way it faces
    float day = vOpen.x * (.2 + .8 * max(0., -N.x)) / (1. + .22 * max(0., vW.x + 2.)) + vOpen.y * (.2 + .8 * max(0., N.x)) / (1. + .22 * max(0., 2. - vW.x))
      + vOpen.z * (.2 + .8 * max(0., N.y)) / (1. + .2 * max(0., 2.4 - vW.y)) + vOpen.w * (.14 + .6 * max(0., -N.y))
      + uEnds.x * exp(-vW.z / 4.5) * (.2 + .8 * max(0., -N.z)) + uEnds.y * exp((vW.z - ${n(LENGTH)}) / 4.5) * (.2 + .8 * max(0., N.z));
    day = mix(1.15 * day, .82 + .3 * N.y, out1);
    // the lamps: two along the ceiling, and a little under the lockers, over the seats
    vec2 across = vW.xy, na = N.xy;
    float rows = step(${n(FRONT)}, vW.z) * step(vW.z, ${n(AFT)});
    float lamps = .14 + .11 * (strip(vec2(.64, 2.17), across, na, .55) + strip(vec2(-.64, 2.17), across, na, .55))
      + rows * .018 * (strip(vec2(.85, 1.64), across, na, .16) + strip(vec2(-.85, 1.64), across, na, .16))
      + (1. - rows) * .07 * strip(vec2(-.3, 2.15), across, na, .7) + .035 * abs(N.z);
    // and what is shut in gets less of it: under the seats, behind them, up under the lockers
    float low = 1. - smoothstep(0., .72, vRest.y), side = smoothstep(.2, .42, abs(vRest.x));
    float ao = 1. - rows * (.52 * low * side + .22 * smoothstep(1.25, 1.75, abs(vRest.x)) * smoothstep(.75, 1.55, vRest.y) * step(vRest.y, 1.66))
      - (1. - rows) * .22 * (1. - smoothstep(0., .5, vRest.y));
    ao *= 1. - rows * .16 * (1. - smoothstep(.0, .09, abs(mod(vRest.z - ${n(FRONT + .72)}, ${n(PITCH)}) - .08))) * (1. - smoothstep(.55, 1.1, vRest.y)) * side;
    vec3 light = vec3(1.) * day + vec3(1.03, 1.01, .95) * (lamps * ao * uPower * (1. - out1));
    // (outside, while there is still an airport: the light of the bridge)
    if (hull && uDay < .5) light = vec3(.3 + .12 * N.y);
  #endif
    vec3 col = light * (alb + gloss * (.3 + pow(max(0., reflect(-V, N).y), 6.) + pow(1. - max(0., dot(N, V)), 4.))) + glow;
    if (white > .5) col = vec3(${n(WHITE)});
    // out there it is only white, and what is far enough off is part of it; in the end so is everything
    col = mix(vec3(${n(WHITE)}), col, exp(-pow(dist / uVeil, 2.)));
    gl_FragColor = vec4(col, 1.);
  }`;

// the boxes `parts` as one instanced geometry
function boxes(parts) {
  const data = new Float32Array(parts.length * FLOATS), g = new THREE.InstancedBufferGeometry(), die = new THREE.BoxGeometry();
  parts.forEach((p, k) => data.set([p.x, p.y, p.z, p.w, p.h, p.d, ...p.q, ...(p.mat >= 100 ? [1, 1, 1] : linear(p.color)), p.mat + p.r, p.g], k * FLOATS));
  g.setAttribute('position', die.attributes.position); g.setAttribute('normal', die.attributes.normal); g.setIndex(die.index);
  const all = new THREE.InstancedInterleavedBuffer(data, FLOATS); let o = 0;
  for (const [name, size] of [['aAt', 3], ['aSize', 3], ['aTurn', 4], ['aLook', 4], ['aGroup', 1]]) { g.setAttribute(name, new THREE.InterleavedBufferAttribute(all, size, o)); o += size; }
  g.instanceCount = parts.length;
  return g;
}

export class Wreck {
  // uniforms: the world's own (its textures); world: the scene of the level, where it stands until it leaves
  constructor(uniforms, world) {
    this.world = world;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(WHITE, WHITE, WHITE);
    const shared = {
      uTex: uniforms.uTex, uScale: uniforms.uScale, uMotion: { value: null }, uT: { value: 0 }, uShake: { value: 0 }, uPower: { value: 1 }, uVeil: { value: 400 }, uDoor: { value: Math.PI }, uDay: { value: 0 }, uHung: { value: -1 },
      uOpen: { value: new Float32Array((OPEN + 1) * 4) }, uEnds: { value: new THREE.Vector2() }, uFrom: { value: new THREE.Vector3() }, uEye: { value: new THREE.Vector3() },
    };
    const make = (defines) => new THREE.ShaderMaterial({ vertexShader: 'uniform vec3 uFrom, uEye;\n' + VERTEX, fragmentShader: 'uniform vec3 uEye;\n' + FRAGMENT, uniforms: shared, defines });
    this.material = make({}); this.bridgeMaterial = make({ BRIDGE: 1 });
    this.mesh = null; this.bridge = null; this.key = null;
  }
  // The one that is at (x, z): the middle of its aisle, the inside of its cockpit bulkhead
  make(seed, x, z) {
    const key = seed + ',' + x + ',' + z;
    if (this.key === key) return;
    this.drop(); this.key = key;
    const craft = build(seed);
    this.order = new Breakup(craft);
    this.texture = new THREE.DataTexture(this.order.motion, ACROSS, this.order.high, THREE.RGBAFormat, THREE.FloatType); this.texture.needsUpdate = true;
    const mesh = (parts, material) => { const m = new THREE.Mesh(boxes(parts), material); m.frustumCulled = false; m.matrixAutoUpdate = false; return m; };
    this.mesh = mesh(craft.parts, this.material); this.bridge = mesh(buildBridge(), this.bridgeMaterial);
    this.mesh.renderOrder = -1;   // (what is behind it is not drawn over it in vain)
    this.world.add(this.mesh, this.bridge);
    this.x = x; this.z = z;
    const u = this.material.uniforms; u.uMotion.value = this.texture; u.uFrom.value.set(x, 0, z); u.uOpen.value = this.order.open;
    u.uHung.value = craft.groups.findIndex((g) => g.kind === 'entry'); u.uDoor.value = Math.PI; u.uDay.value = 0; u.uPower.value = 1; u.uVeil.value = 400; u.uT.value = 0; u.uShake.value = 0; u.uEnds.value.set(0, 0);
  }
  // away from the airport, into the white
  leave() { if (this.mesh.parent !== this.scene) { this.scene.add(this.mesh); this.world.remove(this.bridge); this.material.uniforms.uDay.value = 1; } }
  get left() { return this.mesh?.parent === this.scene; }
  craftZ(g) { return [cuts[g.slot], cuts[g.slot + 1]]; }
  drop() {
    if (!this.mesh) return;
    for (const m of [this.mesh, this.bridge]) { m.removeFromParent(); m.geometry.dispose(); }
    this.texture.dispose(); this.mesh = this.bridge = this.order = this.key = null;
  }
  // how far the door has still to swing (rad: PI as it stands open, 0 shut)
  door(a) { this.material.uniforms.uDoor.value = a; }
  // before anything happens to it: only where the lens is
  look(p) { this.material.uniforms.uEye.value.set(p.x - this.x, p.eyeY(), p.z - this.z); }
  // t: seconds since the door; p: the player
  update(t, dt, p, { shake, power, veil }) {
    const u = this.material.uniforms, o = this.order;
    o.update(t, dt, { x: p.x - this.x, z: p.z - this.z, look: -Math.cos(p.yaw) });
    if (o.dirty) { this.texture.needsUpdate = true; o.dirty = false; }
    u.uT.value = t; u.uShake.value = shake; u.uPower.value = power; u.uVeil.value = veil; u.uEnds.value.set(...o.ends); this.look(p);
  }
}
