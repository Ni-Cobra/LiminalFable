import * as THREE from 'three';
import { SURFACES, scales, NL } from './textures.js';
import { AIRPORT } from './airport-roof.js';
import { HAZE, PIT } from './haze.js';
import { FAIL } from './failing.js';
import { PAINTS } from './gympieces.js';

// sky: colour the SKY layer glows with by itself (black = it is an ordinary lit surface);
// horizon: what that sky fades to with distance
// vast: there are halls too big to see across: far away it goes the colour of the haze there, as bright as that is, and not `clear` (main.js `air`)
export const LOOK = [
  { // carpet level
    fogCol: [0.5, 0.44, 0.26], fogDen: 0.0156, clear: [0.05, 0.043, 0.026],
    flickCol: [1.0, 0.93, 0.72], baseboard: 1, baseCol: [0.07, 0.05, 0.03],
    waterTint: [0.3, 0.7, 0.7], exposure: 1.0, noise: 0.037, tint: [1.02, 1.0, 0.92], bloom: 0.46,
    sky: [0, 0, 0], horizon: [0, 0, 0],
  },
  { // tile level
    fogCol: [0.62, 0.78, 0.82], fogDen: 0.0138, clear: [0.06, 0.075, 0.08],
    flickCol: [0.9, 1.0, 1.1], baseboard: 0, baseCol: [0, 0, 0],
    waterTint: [0.16, 0.62, 0.66], exposure: 1.05, noise: 0.023, tint: [0.97, 1.0, 1.03], bloom: 0.47,
    sky: [0, 0, 0], horizon: [0, 0, 0],
  },
  { // the mall after hours
    fogCol: [0.7, 0.67, 0.6], fogDen: 0.0108, clear: [0.08, 0.076, 0.068],
    flickCol: [1.0, 0.92, 0.8], baseboard: 1, baseCol: [0.1, 0.095, 0.09],
    waterTint: [0.25, 0.75, 0.78], exposure: 1.0, noise: 0.028, tint: [1.02, 1.0, 0.96], bloom: 0.54,
    sky: [0, 0, 0], horizon: [0, 0, 0],
  },
  { // the sports centre
    fogCol: [0.6, 0.64, 0.68], fogDen: 0.0105, clear: [0.055, 0.06, 0.068],
    flickCol: [0.95, 1.0, 1.05], baseboard: 0, baseCol: [0, 0, 0],
    waterTint: [0.2, 0.6, 0.66], exposure: 1.03, noise: 0.029, tint: [0.99, 1.0, 1.01], bloom: 0.5, vast: 1,
    sky: [0, 0, 0], horizon: [0, 0, 0],
  },
  { // the estate
    fogCol: [0.5, 0.55, 0.78], fogDen: 0.0102, clear: [0.03, 0.04, 0.085],
    flickCol: [0.75, 0.85, 1.0], baseboard: 0, baseCol: [0, 0, 0],
    waterTint: [0.2, 0.5, 0.6], exposure: 1.1, noise: 0.043, tint: [0.97, 0.99, 1.05], bloom: 0.61,
    sky: [0.2, 0.24, 0.44], horizon: [0.03, 0.04, 0.085],
  },
  { // the playground
    fogCol: [0.66, 0.63, 0.6], fogDen: 0.0112, clear: [0.06, 0.057, 0.056],
    flickCol: [1.0, 0.96, 0.88], baseboard: 0, baseCol: [0, 0, 0],
    waterTint: [0.3, 0.75, 0.78], exposure: 1.0, noise: 0.031, tint: [1.02, 1.0, 0.97], bloom: 0.52,
    sky: [0, 0, 0], horizon: [0, 0, 0],
  },
  { // the airport. Its sky is a roof that is not there (airport-roof.js). `below`: how it is underground, from y0 down to y1 (main.js)
    fogCol: [0.5, 0.545, 0.57], fogDen: 0.0054, clear: [0.225, 0.245, 0.255],
    flickCol: [0.88, 1.0, 1.1], baseboard: 0, baseCol: [0, 0, 0],
    waterTint: [0.2, 0.6, 0.66], exposure: 1.0, noise: 0.027, tint: [0.99, 1.0, 1.0], bloom: 0.5,
    sky: [1, 1, 1], horizon: [0.225, 0.245, 0.255],
    below: { y0: -1.2, y1: -4.6, fogCol: [0.42, 0.44, 0.45], fogDen: 0.0125, clear: [0.02, 0.0215, 0.023] },
  },
];

// Distance: whatever the level's own fog leaves, the world melts into the background colour
// (`clear`) between these two distances (m). Blocks stream in 5 around yours, so the loaded
// world reaches at least 120 m along an axis; past FAR[1] nothing is drawn but that colour, and its
// edge (blocks still arriving, the void beyond) is never seen.
export const FAR = [66, 110];
const farUniforms = () => ({ uAir: { value: null }, uAirPer: { value: new THREE.Vector3() }, uFarCol: { value: new THREE.Vector3() }, uFar: { value: new THREE.Vector2(...FAR) } });

// The darkness the thing carries: a soft-edged ball around its body, and a smaller one where
// each foot holds on. 1 = untouched, down to almost nothing.
export const NFEET = 12;
const NFAIL = FAIL.lamps;
export const DARK = /* glsl */ `
float dark(vec3 p, bool feet){
  float k = (1.0 - smoothstep(uDarkR * 0.25, uDarkR, length(p - uDark.xyz))) * 0.95;
  if (feet) for (int i = 0; i < ${NFEET}; i++) k = max(k, (1.0 - smoothstep(0.2, 1.7, length(p - uFeet[i]))) * 0.85);
  return 1.0 - uDark.w * k;
}
// what is left of the baked light where a circuit has gone for a moment (happenings.js; the same sum as power() there):
// in the box (x0, z0, x1, z1), soft at its edges, and between two places along a line, which is how a row goes at a time
uniform vec4 uOutBox, uOutRun, uOutAir;
// ... and round the lamps that fail in a chase (failing.js; the same sum there): a few soft balls, wider than they are high and
// hardly any of them over the lamp. small: for a lamp itself, so that the ones beside it stay as they are
uniform vec4 uFail[${NFAIL}], uFailWide;
float failing(vec3 p, float small){
  float left = 1.;
  if (dot(uFailWide, vec4(1.)) > 0.) for (int i = 0; i < ${NFAIL}; i++) {
    vec3 d = p - uFail[i].xyz; d.y *= d.y > 0. ? 3. : .55;
    left *= 1. - uFail[i].w * (1. - smoothstep(.3, 1., length(d) / max(.001, uFailWide[i] * small)));
  }
  return left;
}
float circuit(vec3 p){
  if (uOutAir.w <= 0.0 || p.y < uOutAir.x || p.y > uOutAir.y) return 1.0;
  vec2 d = max(uOutBox.xy - p.xz, p.xz - uOutBox.zw);
  float t = dot(p.xz, uOutRun.xy);
  return 1.0 - uOutAir.w * (1.0 - smoothstep(0.0, uOutAir.z, max(d.x, d.y)))
    * smoothstep(uOutRun.z - 1.6, uOutRun.z + 1.6, t) * (1.0 - smoothstep(uOutRun.w - 1.6, uOutRun.w + 1.6, t));
}
float power(vec3 p, float small){ return circuit(p) * failing(p, small); }
float power(vec3 p){ return power(p, 1.); }
`;
// (one set of them, for every material there is. uOutAir: from and to what height, how soft the edges, how dark)
export const CIRCUIT = { uOutBox: { value: new THREE.Vector4() }, uOutRun: { value: new THREE.Vector4(1, 0, -1e5, 1e5) }, uOutAir: { value: new THREE.Vector4() }, uBoards: { value: 0 },
  uFail: { value: Array.from({ length: NFAIL }, () => new THREE.Vector4()) }, uFailWide: { value: new THREE.Vector4() } };   // (uBoards: how much every split-flap board is turning over, 0..1)

// The way out of the baths: the bottom of its pool is pure light. Up to two pools at a time (xz of
// the centre, the floor, the half width; w = 0: none) and how deep they are; the shaft walls go
// white as they near the bottom. uMilk (0..1): how far into the white the eye is (under water in
// that pool): the water itself goes white around you.
export const NGLOW = 2;
const GLOW = /* glsl */ `
uniform vec4 uGlow[${NGLOW}]; uniform float uGlowD; uniform vec3 uGlowCol;
float glowIn(vec3 p, float pad){
  for (int i = 0; i < ${NGLOW}; i++) {
    vec4 q = uGlow[i];
    if (q.w > 0.0 && max(abs(p.x - q.x), abs(p.z - q.y)) - q.w < pad && p.y <= q.z + uGlowD + 0.05) return max(0.0, p.y - q.z);
  }
  return -1.0;
}
float glow(vec3 p){ float h = glowIn(p, 0.02); return h < 0.0 ? 0.0 : exp(-h / 3.2); }
`;
const glowUniforms = () => ({
  uGlow: { value: Array.from({ length: NGLOW }, () => new THREE.Vector4()) }, uGlowD: { value: 20 },
  uGlowCol: { value: new THREE.Vector3(6, 6, 6) }, uMilk: { value: 0 },
});

// The light on the camcorder (lamp.js): a warm, narrow beam from just over the lens, hot in the middle:
// a pool of light in the middle of the frame, and barely a glimmer round it. It sits so close to the lens that what it
// lights hides its own shadows. xyz: where it is, w: how bright; the way it points; and how wide it is thrown (0..1: 1 in a chase). The world adds
// it to the baked light; the darkness the thing carries swallows it like any other.
export const LAMPLIGHT = /* glsl */ `
uniform vec4 uLamp; uniform vec3 uLampDir; uniform float uLampWide;
vec3 lamp(vec3 p, vec3 n){
  if (uLamp.w <= 0.) return vec3(0.);
  vec3 l = uLamp.xyz - p;
  float d = length(l); l /= max(d, .001);
  float c = dot(-l, uLampDir);
  float beam = smoothstep(.925 - .2 * uLampWide, .975 - .06 * uLampWide, c) * (.38 + .62 * smoothstep(.96, .998, c)) + (.02 + .08 * uLampWide) * smoothstep(.3, .9, c);
  float fall = (1. - smoothstep(14., 32., d)) / (.9 + 4.5 * uLampWide + (.2 - .11 * uLampWide) * d * d);   // (thrown wide it reaches further, and is no more of a glare from close by)
  return vec3(1., .85, .62) * (uLamp.w * beam * fall * (.12 + .88 * max(0., dot(n, l))));
}
`;
const lampUniforms = () => ({ uLamp: { value: new THREE.Vector4() }, uLampDir: { value: new THREE.Vector3(0, 0, -1) }, uLampWide: { value: 0 } });

const mirrorUniforms = () => ({
  uMirrors: { value: [null, null, null, null] },
  uPlanes: { value: new THREE.Vector4().setScalar(-10000) }, uMirrorPx: { value: new THREE.Vector2() },
});
const MIRROR = /* glsl */ `
uniform sampler2D uMirrors[4];
uniform vec4 uPlanes;
uniform vec2 uMirrorPx;
int mirrorAt(float h) {
  vec4 d = abs(uPlanes - h);
  if (d.x < .01) return 0;
  if (d.y < .01) return 1;
  if (d.z < .01) return 2;
  if (d.w < .01) return 3;
  return -1;
}
vec3 mirror(int slot, vec2 warp, float level) {
  // On the mirror plane both cameras project to the same pixel, with X
  // reversed by the reflected up vector. Oblique clipping only changes Z.
  vec2 tex = gl_FragCoord.xy * uMirrorPx;
  tex.x = 1. - tex.x;
  float fade = smoothstep(0., .045, min(min(tex.x,tex.y),min(1.-tex.x,1.-tex.y)));
  tex = clamp(tex + warp * fade, .001, .999);
  // WebGL requires constant sampler indices. The two smallest views use
  // quarter resolution, so start one mip sharper there.
  if (slot == 0) return textureLod(uMirrors[0], tex, level).rgb;
  if (slot == 1) return textureLod(uMirrors[1], tex, level).rgb;
  if (slot == 2) return textureLod(uMirrors[2], tex, max(0.,level-1.)).rgb;
  return textureLod(uMirrors[3], tex, max(0.,level-1.)).rgb;
}
`;

// The patch stores dH/dx, dH/dz, height and entrained air. Keep the
// unperturbed waterline for mirror selection and for stacked cascades.
const waveUniforms = () => ({ uWaves: { value: null }, uPatch: { value: new THREE.Vector4() } });
const WAVES = /* glsl */ `
uniform sampler2D uWaves;
uniform vec4 uPatch;
vec4 waves(vec2 pos, float level) {
  vec2 uv = (pos-uPatch.xy)*uPatch.w;
  float edge = max(abs(uv.x-.5),abs(uv.y-.5));
  if (uPatch.w == 0. || abs(level-uPatch.z) > .01 || edge > .48) return vec4(0.);
  vec4 a = textureLod(uWaves,uv,0.);
  a.xyz = (255.*a.xyz-128.)/vec3(128.,128.,512.);
  return a*(1.-smoothstep(.38,.48,edge));
}
`;

export const COMMON = /* glsl */ `
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float caustic(vec2 p, float t){
  // The bright folds move across each other more slowly than the water.
  vec2 q = p*2.7;
  q += .78 * sin(q.yx*1.51 + t*vec2(.55,-.71)) + .29 * sin(q.yx*3.1 - t*.53);
  float a = sin(q.x*1.3 + .8*t) + sin(q.y*1.6 - .55*t);
  float b = cos(dot(q,vec2(.8,1.3)) + .54*t) - cos(q.x*1.71 - .33*t);
  float edge = min(abs(a+.26*b), abs(b+.35*a));
  return .11 + (.56 + .5*vn(p + .17*t)) * exp(-edge*10.);
}
`;

// (plain: nothing but the light, to find out what the rest of it costs: ?off=shade)
export function makeWorldMaterial(plain = false) {
  const m = new THREE.ShaderMaterial({
    uniforms: {
      uTex: { value: null }, uSurface: { value: null }, uLevel: { value: 0 }, uPolished: { value: SURFACES[0].polished },
      uScale: { value: scales(0).map((s) => new THREE.Vector2(s, s)) },
      uSky: { value: new THREE.Vector3() }, uHorizon: { value: new THREE.Vector3() },
      uFogCol: { value: new THREE.Vector3() }, uFogDen: { value: 0.03 },
      uFlick: { value: 1 }, uFlickCol: { value: new THREE.Vector3() },
      uBase: { value: 1 }, uBaseCol: { value: new THREE.Vector3() },
      uWaterTint: { value: new THREE.Vector3() },
      uTime: { value: 0 }, uRoof: { value: 1 },
      // the thing: the light dies around its body (xyz, w: how much) and under each of its feet
      uDark: { value: new THREE.Vector4(0, 0, 0, 0) }, uDarkR: { value: 8 },
      uFeet: { value: Array.from({ length: NFEET }, () => new THREE.Vector3(0, -1e4, 0)) },
      ...farUniforms(), ...glowUniforms(), ...mirrorUniforms(), ...waveUniforms(), ...lampUniforms(), ...CIRCUIT, ...PIT,
    },
    vertexShader: /* glsl */ `
      attribute vec4 aLight; attribute vec4 aInfo;
      attribute vec3 aIncident; varying vec3 vIncident;
      varying vec4 vLight; varying vec4 vInfo; varying vec3 vW; varying vec3 vV;
      void main(){
        vIncident = aIncident; vLight = aLight; vInfo = aInfo; vW = position;
        vV = cameraPosition - position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      precision highp float; precision highp sampler2DArray;
      uniform sampler2DArray uTex, uSurface; uniform int uLevel, uPolished; varying vec3 vIncident; uniform vec2 uScale[${NL}]; uniform vec3 uSky; uniform vec3 uHorizon;
      uniform float uFlick; uniform vec3 uFlickCol;
      uniform float uBase; uniform vec3 uBaseCol; uniform vec3 uWaterTint; uniform float uTime;
      uniform vec4 uDark; uniform float uDarkR; uniform vec3 uFeet[${NFEET}];
      varying vec4 vLight; varying vec4 vInfo; varying vec3 vW; varying vec3 vV;
      ${COMMON}
      ${DARK}
      ${HAZE}
      ${GLOW}
      ${LAMPLIGHT}
      ${MIRROR}
      ${WAVES}
      ${AIRPORT}
      const vec3 PAINT[${PAINTS.length}] = vec3[${PAINTS.length}](${PAINTS.map((c) => `vec3(${c.map((v) => v.toFixed(3))})`)});
      void main(){
        float code = floor(vInfo.x + 0.5);
        float layer = floor(code / 4.0 + 0.01);
        float axis = code - layer * 4.0;
        int li = int(layer);
        bool face = axis > 2.5;   // one of the rock's, at any angle (rockmesh.js: it brings its own uv)
        vec2 uv = face ? vInfo.yz : axis < 0.5 ? vW.xz : (axis < 1.5 ? vec2(vW.z, vW.y) : vec2(vW.x, vW.y));
        // (a belt: the picture on it runs past. How fast is in aInfo.w: beltmesh.js)
        if (uLevel == 6 && vInfo.w < -20000.5) uv.y -= mod(uTime * (-20000. - vInfo.w) * .001, 64.);
        float wdep = vInfo.w - vW.y;
        vec2 sampleUV = uv;
        if (wdep > 0. && cameraPosition.y > vInfo.w) {
          // Follow the eye ray up to the water surface. Warp the submerged
          // pattern there, pinning it at the waterline.
          vec2 entry = vW.xz + vV.xz * (wdep / max(.001,vV.y));
          vec2 drift = sin(6.7*entry + .69*uTime + 2.4*sin(entry.yx*3.3 - uTime*.6));
          vec2 slope = waves(entry,vInfo.w).xy;
          sampleUV += (.017*drift + .009*sin(entry.yx*16. - uTime) + .27*slope) * min(1.,wdep);
        }
        // (the playground's padded walls are one picture in five colours, and its bare walls painted blockwork: what a level has places for, textures.js)
        int tl = li; vec3 dye = vec3(1.);
        if (uLevel == 5 && !face) {
          if (li == 3 || li == 4 || li == 6 || li == 7 || li == 17) { tl = 3; dye = li == 3 ? vec3(.42,.03,.02) : li == 4 ? vec3(.62,.3,.022) : li == 6 ? vec3(.022,.085,.34) : li == 7 ? vec3(.03,.2,.055) : vec3(.55,.11,.014); }
          else if (li == 5 && axis > .5) tl = 17;
        }
        vec2 tuv = sampleUV * uScale[tl];
        if (li == 8) tuv = vec2(vInfo.z, vInfo.y / 2.1);
        if (uLevel == 6 && (li == 17 || li == 19)) tuv.y += 9.75 * uScale[li].y;   // (the trains: painted from the floor of a carriage up, and that is where the platforms are)
        // (the playground's painted walls: what is on them begins at their foot, and the last of it goes on up)
        if (uLevel == 5 && axis > .5 && !face && (li == 11 || li == 13)) tuv.y = clamp(vInfo.y == 100. ? .97 : (vInfo.y < 90. ? vInfo.y : vInfo.y - 100.) * uScale[li].y, .004, .97);
        bool blank = false;
        if (uLevel == 5 && li == 11 && axis > .5 && !face) {
          // The painted wall at the size of a wall. The hills rise and fall over the length of it, and most of the clouds that would come round every four metres nobody ever got to
          float along = uv.x * .25, one = h21(vec2(floor(along), axis * 7.3));
          if (tuv.y < .95) tuv.y = max(.004, tuv.y - .085 * smoothstep(.03,.12,tuv.y) * (vn(vec2(uv.x * .11, axis)) - .25) * (1. - smoothstep(.36,.42,tuv.y)));
          blank = tuv.y > .345 && one < .62;
          if (tuv.y > .4 && one > .62) tuv.y += .16 * (one - .81);
        }
        if (uLevel == 5 && face && vInfo.w < -10000.5) {   // (what is built brings the colour of its skin: softplay.js)
          float q = floor(-10002. - vInfo.w + .5); vec3 p = vec3(mod(floor(q / 1024.), 32.), mod(floor(q / 32.), 32.), mod(q, 32.)) / 31.; dye = p * p;
        }
        vec3 alb = texture(uTex, vec3(tuv, float(tl))).rgb * dye;
        vec4 micro = texture(uSurface, vec3(tuv, float(tl)));
        if (blank) { alb = vec3(.105,.268,.428) * (.93 + .14 * vn(uv * vec2(1.1,15.)) + .05 * vn(uv * 1.3)); micro = vec4(.5,.5,.78,0.); }
        if (uLevel == 5 && li == 5 && tl == 17) {
          // Gloss to the height of a grown-up's shoulder, one colour to a stretch of building, a line, and cream to the roof
          vec2 there = axis < 1.5 ? vec2(sign(vV.x), 0.) : vec2(0., sign(vV.z));
          float pick = h21(floor((vW.xz + .2 * there) / 48.) * 1.71 + 3.3), high = vInfo.y < 90. ? vInfo.y : vInfo.y - 100. + 200. * step(vInfo.y, 100.), edge = pick < .5 ? 1.5 : 1.1, soft = .004 + fwidth(high);
          vec3 coat = pick < .27 ? vec3(.42,.66,.72) : pick < .5 ? vec3(.92,.68,.3) : pick < .74 ? vec3(.5,.72,.5) : vec3(.8,.45,.36);
          alb *= mix(coat, vec3(1.02,1.,.93), smoothstep(edge - soft, edge + soft, high));
          alb = mix(alb, coat * .16, .85 * (1. - smoothstep(.03, .03 + soft, abs(high - edge))));
          if (high < edge) micro.b *= .74;
        }
        vec3 V = normalize(vV);
        if (uLevel == 1 && !face && (li < 4 || li == 6 || li == 7)) {
          // No two tiles came out of the kiln the same. By their place in the world, or a wall repeats itself every metre
          float n = li == 1 ? 16. : li == 2 || li == 7 ? 4. : 8.;
          vec2 cell = floor(tuv * n + .001);
          float q = h21(cell * .173 + axis * 3.7 + 11.3), odd = h21(cell.yx * .311 + 5.1);
          float far = 1. - smoothstep(.3, .9, max(fwidth(tuv.x), fwidth(tuv.y)) * n);
          float mixed = li == 1 ? .26 : li == 3 ? .24 : li == 6 ? .34 : .1;
          alb *= 1. + far * (1. - micro.a) * ((q - .5) * mixed + (odd > .985 ? .16 : odd < .012 ? -.2 : 0.));
        }
        if (uLevel == 3 && !face && axis > .5 && (li == 6 || li == 5)) {
          // The sports centre's walls have gloss paint to the height of an elbow, one colour to a stretch of building
          vec2 side = axis < 1.5 ? vec2(sign(V.x), 0.) : vec2(0., sign(V.z));
          float pick = h21(floor((vW.xz + .2 * side) / 24.) * 1.37 + 9.1), high = vInfo.y < 90. ? vInfo.y : vInfo.y - 100. + 200. * step(vInfo.y, 100.);
          vec3 coat = pick < .24 ? vec3(.62,.86,.72) : pick < .46 ? vec3(.52,.74,.93) : pick < .64 ? vec3(1.08,.86,.47) : pick < .76 ? vec3(.86,.45,.36) : vec3(.93,.95,.93);
          if (li == 5 && abs(high + vInfo.z - 5.75) < .55) pick = 1.;   // (but the squash courts are white from top to bottom: 5.4 to 6.2 m)
          if (pick > .76) coat = vec3(1.,.99,.95);
          float edge = 1.24 + .004 * vn(uv * 9.), soft = .006 + fwidth(high);
          alb *= mix(coat, vec3(1.05,1.03,.96), smoothstep(edge - soft, edge + soft, high));
          if (pick <= .76) alb = mix(alb, coat * .22, (1. - smoothstep(.022, .022 + soft, abs(high - edge))) * .8);
          if (high < edge) micro.b *= .72;
        }
        if (uLevel == 3 && axis < .5 && V.y > 0. && (li < 4 && li > 0 || li == 7 || li == 23)) {
          // The fields, at the size of a field: from across a hall it is what somebody did to them that says what they are made of. Up close it is the texture's
          float wide = vn(vW.xz * .083 + 3.7), mid = vn(vW.xz * .31 + 11.), away = smoothstep(4., 22., length(vV));
          if (li == 1) {   // grass: mown up and down, laid in rolls, gone yellow where the light never came
            vec2 row = vec2(vW.x / 5.5, vW.z / 4.);
            float up = smoothstep(.0, .035, abs(fract(row.x) - .5) * 2. - .02) * (step(1., mod(row.x, 2.)) - .5);
            alb *= 1. + .3 * up - .1 * mid;
            alb = mix(alb, vec3(.27,.235,.1) * (.7 + .6 * alb.g), .75 * smoothstep(.6, .86, .7 * wide + .3 * mid));
            alb *= 1. - .22 * (1. - smoothstep(.0, .012 + fwidth(row.y), abs(fract(row.y) - .5))) * (1. - away);
          } else if (li == 3) {   // sand: raked over in long curves, darker where it is damp
            float rake = sin((vW.x + 7. * vn(vW.xz * .045)) * 5.2 + 3. * wide);
            alb *= (1. + .055 * rake) * mix(1.07, .74, smoothstep(.45, .8, .75 * wide + .25 * mid));
          } else if (li == 2) {   // boards: laid in bays, each its own colour, walked grey down the middle
            float bay = h21(floor(vec2(vW.x / 2.4, vW.z / 7.2)) * .37 + 1.9);
            alb *= .9 + .17 * bay;
            alb = mix(alb, vec3(dot(alb, vec3(.4,.4,.2))) * 1.08, .34 * smoothstep(.45, .8, mid) + .12 * wide);
          } else {   // hard court and clay: put down in strips, patched, scuffed pale, with the edges of old puddles
            float strip = h21(vec2(floor(vW.z / 3.6), 4.) * .71), ring = abs(wide - .56);
            alb *= .93 + .12 * strip + .1 * (mid - .5);
            alb = mix(alb, alb * 1.32 + .02, .5 * (1. - smoothstep(.0, .022, ring)) * smoothstep(.3, .7, mid) + .3 * smoothstep(.66, .9, mid));
          }
        }
        if (uLevel == 3 && face && vInfo.w < -10000.5) alb *= PAINT[int(-10000. - vInfo.w + .5)];   // (what a panel of the gym has been painted: gympieces.js)
        if (uLevel == 3 && face && (li == 4 || li == 13)) {
          // What is climbed on: no two panels have been painted the same day, hands have gone over them and left them grey, with chalk
          // rubbed in on top, and shoes have dragged black down them. All of it in patches, where people were
          vec2 sheet = floor(uv * vec2(1.,.5)); float day = h21(sheet * .37 + 4.7), used = smoothstep(.4, .78, .6 * vn(uv * .55 + 17.) + .4 * vn(uv * 1.7));
          float fine = 1. - smoothstep(.2, .8, max(fwidth(uv.x), fwidth(uv.y)) * 40.), grain = vn(uv * 46.), smear = vn(uv * 5.2 + vn(uv * 2.3));
          alb *= .95 + .06 * day + vec3(.012,.0,-.018) * (day - .4);
          // (paint with sand in it, rolled on)
          alb *= 1. + fine * (.08 * (grain - .5) + .05 * (vn(uv * 103.) - .5));
          alb = mix(alb, alb * vec3(.82,.8,.76), used * smoothstep(.55,.85,smear) * .45);
          // chalk: where hands go, a patch the size of a hand, thinning into the grain
          float chalk = smoothstep(.6,.86, vn(uv * 6.3 + 31.) * .72 + grain * .28);
          alb = mix(alb, vec3(.83,.82,.79), used * chalk * (li == 13 || vInfo.w < -10000.5 ? .22 : .5));
          // black rubber where feet go: short marks, a few to a patch
          float rubber = smoothstep(.77,.86, vn(uv * vec2(17.,9.) + vn(uv * 5.) * 2. + 8.)) * smoothstep(.55,.75, vn(uv * 3.1 + 5.)) * (.6 + .4 * grain);
          alb *= 1. - .62 * used * rubber;
        }
        vec3 N = axis < .5 ? vec3(0.,sign(V.y),0.) : axis < 1.5 ? vec3(sign(V.x),0.,0.) : vec3(0.,0.,sign(V.z));
        vec2 slope = micro.rg * 2. - 1.;
        vec3 T = vec3(0.), U = vec3(0.), incident = vIncident;
        if (face) {   // flat: which way it faces is the way its picture lies in space. (T, U: tangents() in holds.js)
          vec3 q = cross(dFdx(vW), dFdy(vW));
          float l = length(q);
          N = l > 1e-14 ? q / l : V;
          // (the plastic of a slide knows which way it faces, and is round. Its light comes from over it)
          if (uLevel == 5 && (li == 14 || vInfo.w < -10000.5) || uLevel == 6 && li == 12) { N = normalize(vIncident + vec3(0.,1e-5,0.)); incident = vec3(.12,.62,.2); }
          if (dot(N, V) < 0.) N = -N;
          U = vec3(0.,1.,0.) - N.y * N;
          if (length(U) < .12) U = vec3(1.,0.,0.) - N.x * N;
          U = normalize(U); T = cross(U, N);
        }
        vec3 bump = face ? T * slope.x + U * slope.y : axis < .5 ? slope.xxy * vec3(1.,0.,1.) : axis < 1.5 ? vec3(0.,slope.y,slope.x) : vec3(slope,0.);
        vec3 normal = normalize(N + bump);
        float roughness = micro.b;
        float gl = (li == 14 || li == 16) ? 0.0 : layer;   // paint on the ground weathers with the ground
        float g = vn(uv * 0.37 + gl * 7.3) * 0.6 + vn(uv * 1.9 + 3.1) * 0.4;
        if (li != 15 && li != 11) {
          // Broad water marks, worn rolls and drips. World scale, independent of the repeat.
          float damp = vn(uv * vec2(.8,.45) + g * .33);
          float runoff = axis < .5 ? vn(uv * 3.6) : vn(uv * vec2(14.,.77) + vn(uv * vec2(6.,1.2)) * .42);
          float mask = smoothstep(.62,.85,damp * .63 + g * .3 + runoff * .17);
          float aged = mask * (face ? .07 : axis < .5 ? (uLevel == 3 && N.y < 0. ? .12 : .31) : .17 + .13 * runoff);   // (nothing ever leaked in the gym)
          if (face) g = mix(g, .6, .6);
          else if (axis < .5) {
            // A brown tide mark around an old leak. The carpet has a softer,
            // darker patch directly below it. Reuse the grain to break the rim.
            if (abs(vInfo.y) < 2. && abs(vInfo.z) < 2.) {
              float r = length(vInfo.yz) + .43*(runoff-.5) + .3*(damp-.5);
              if (N.y < 0.) {
                float ring = 1. - smoothstep(.015,.106,abs(r-.87));
                float stain = .33 * (1.-smoothstep(.72,.97,r)) + .44 * ring;
                alb *= 1. - vec3(.54,.87,1.15) * stain;
              } else aged += .43 * (1. - smoothstep(.24,1.05,r));
            }
          } else if (li != 8) {
            float low = 1. - smoothstep(.1, .2 + .44 * g, vInfo.y);
            aged += low * (.04 + .52 * runoff * damp) + .14 * runoff * (1.-smoothstep(0.,.42,vInfo.z));
            if (uLevel == 1 && abs(wdep) < .24) {
              float line = abs(wdep + .035 + .032 * (runoff - .5));
              aged += (1. - smoothstep(.012,.14,line)) * (.19 + .18 * g + .29 * micro.a);
            }
          }
          bool foam = uLevel == 5 && (tl == 3 || vInfo.w < -10000.5 && (li == 4 || li == 6));
          if (foam) {
            // Vinyl is wiped down, and water runs off it. What dirt there is on it is where people are: shoes along the foot of it, hands about as high as a rail,
            // a grey path where it is walked on. All of it in patches
            float up = face ? vInfo.z * (li == 6 ? 1.15 : 1.) : vInfo.y < 90. ? vInfo.y : 9., patches = smoothstep(.4,.72,.6 * vn(uv * 1.3 + 5.) + .4 * vn(uv * 4.7));
            float feet = 1. - smoothstep(.04,.26,up), hands = 1. - smoothstep(.1,.42,abs(up - 1.05));
            aged = N.y > .7 ? .24 * smoothstep(.45,.75,vn(vW.xz * .8 + 3.) * .6 + vn(vW.xz * 2.7) * .4) : abs(N.y) > .7 ? 0. : patches * (.34 * feet + .13 * hands);
            g = mix(g, .58, .8); mask = 0.;
          }
          if (uLevel == 6 && vW.y > -1.) aged *= .3;   // (the halls of the airport are wiped down every night)
          alb *= (.78 + .38 * g) * (1. - aged * vec3(.82,.93,1.));
          roughness = clamp(roughness + (g - .5) * .21 - .24 * mask, .1, 1.);
          if (uLevel == 0 && li == 2) {
            float roll = fract(uv.x * 2.);
            alb *= 1. - .24 * smoothstep(.989,1.,roll) * (1. - smoothstep(.005,.04,fwidth(uv.x)));
          }
        }
        float wallish = face ? 0. : step(0.5, axis);
        if (wallish > 0.5 && uBase > 0.5 && li != 8 && vInfo.y < 0.1) alb = uBaseCol * (0.8 + 0.4 * g);
        vec3 light = (vLight.rgb + uFlickCol * vLight.a * uFlick);
        float left = power(vW, li == 15 ? .4 : 1.);
        if (uDark.w > 0.0) left *= dark(vW, true);
        light *= left;
        // deep under water the light from above gives out, a little more every metre past the
        // first few (a lamp down there still glows, dimmed by the water it shines through)
        if (wdep > 2.5) light *= exp(-(wdep - 2.5) * (li == 15 ? 0.035 : 0.2));
        float ao = 1.0;
        if (wallish > 0.5 && li != 8) ao = mix(0.66, 1.0, smoothstep(0.0, 0.5, vInfo.y)) * mix(0.72, 1.0, smoothstep(0.0, 0.4, vInfo.z));
        bool sky = li == 11 && uSky.r + uSky.g + uSky.b > 0.0;   // a ceiling that passes for a sky gives its own light
        float dist = length(vV);
        float ndv = clamp(dot(normal, V), 0., 1.);
        float lum = dot(light, vec3(0.3, 0.5, 0.2));
        vec3 beam = lamp(vW, normal);
        if (uDark.w > 0.0) beam *= dark(vW, true);
        vec4 fog = haze(vW, dist, left);
        vec3 room = uFogCol * (0.036 + min(lum, 1.3) * .65);   // (what a polished thing has round it to mirror)
        vec3 col = alb * light * ao;
        if (sky) {
          float wash = vn(uv * .072 + vn(uv * .25) * .24);
          col = alb * uSky * (.57 + .66 * wash);
          if (uLevel != 6) fog.rgb = uHorizon;
          else col = roof(cameraPosition, normalize(-vV), uHorizon);
        } else if (li != 15) {
          // The first moment is small in indirect light. Keep the bounce soft there.
          float strength = min(1., length(incident));
          vec3 L = incident / max(.01, length(incident));
          float facing = dot(normal,L);
          float diffuse = wallish > .5 || (face && abs(N.y) < .7) ? .53 + .76 * max(0., facing) : .81 + .26 * facing;
          if (N.y < -.5) diffuse = .78;
          col *= mix(1., diffuse, strength) * (1. + dot(bump,L) * .65);
          vec3 H = normalize(L + V + vec3(.0001));
          float spec = pow(max(dot(H,normal), 0.), mix(68., 5., roughness));
          float fresnel = pow(1. - ndv, 4.);
          // The lamp is at the eye: a polished surface faced squarely throws it straight back.
          float glare = pow(1. - roughness, 2.) * pow(ndv, 60.);
          col += beam * (alb * mix(1., ao, .5) + .3 * glare);
          float sheen = pow(1. - roughness, 2.);
          col += light * (.012 + .22 * sheen) * spec * strength * ao;
          col += room * (.035 + .26 * sheen) * fresnel * ao;
          int slot = mirrorAt(vW.y - (uLevel == 1 ? .05 : 0.));
          if (slot >= 0 && N.y > .5 && vInfo.w < vW.y && (uPolished & (1 << li)) != 0) {
            bool street = uLevel == 4 && (li == 0 || li == 1 || li == 14 || li == 16);
            float wet = street ? .19 + smoothstep(.48,.73,g) * .60 : 1.;
            float r = roughness * (street ? .49 : 1.);
            float rate = (.085 + .69 * fresnel) * (1. - r) * wet;
            vec2 warp = (slope * .04 + vec2(g-.5, vn(uv*5.)-.5) * .008);
            // (never up the picture: past the foot of a wall the mirror has whatever is behind it)
            warp.y = -.006 - abs(warp.y) - .5 * abs(warp.x);
            // (the baths' mirror lies at the waterline, a hand below the deck: look that much further down the picture)
            if (uLevel == 1) warp.y -= .11 / max(.6, dist);
            vec3 reflected = mirror(slot, warp, .3 + r*4.);
            col = mix(col, reflected, rate) + reflected * .05 * wet * sheen;
          }
        }
        float wl = vInfo.w;
        if (vW.y < wl) {
          float dep = wl - vW.y;
          vec2 cp = axis < 0.5 ? vW.xz : vW.xz + vW.y * 0.7;
          col *= mix(vec3(1.0), uWaterTint, 1.0 - exp(-dep * 1.6));
          col += col * caustic(cp, uTime) * exp(-dep * 0.5) * 0.9;
        }
        col = mix(col, fog.rgb, fog.a);
        // the bottom of the way out is nothing but light, and it shines through the water
        float gw = glow(vW);
        if (gw > 0.0) col = mix(col, uGlowCol, gw * (1.0 - 0.5 * fog.a));
        col = mix(col, uFarCol, farFog(dist)) * pit(vW);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  if (plain) m.fragmentShader = 'varying vec4 vLight; void main(){ gl_FragColor = vec4(.4 * (vLight.rgb + vLight.a), 1.); }';
  return m;
}

// (uniforms: the world's own, all of them: it is in the same air)
export function makeWaterMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms,
    vertexShader: /* glsl */ `
      attribute vec3 aLight;
      varying vec3 vLight; varying vec3 vW; varying vec3 vV;
      ${WAVES}
      void main(){
        vLight = aLight; vW = position;
        vec3 surface = position;
        // Flatten the coarse mesh at lens contact. The finer normal
        // field still refracts the view right through the waterline.
        float clear = smoothstep(.02,.24,abs(cameraPosition.y-position.y));
        surface.y += waves(position.xz,position.y).z * clear;
        vV = cameraPosition - surface;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(surface, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform float uTime; uniform vec3 uWaterTint;
      uniform vec4 uDark; uniform float uDarkR; uniform vec3 uFeet[${NFEET}];
      varying vec3 vLight; varying vec3 vW; varying vec3 vV;
      ${COMMON}
      ${DARK}
      ${HAZE}
      ${GLOW}
      ${LAMPLIGHT}
      ${MIRROR}
      ${WAVES}
      float hgt(vec2 p){ float t = uTime;
        return sin(p.x*2.1 + t*1.1 + sin(p.y*1.3 + t*0.7)) * 0.5 + sin(p.y*2.7 - t*0.9 + sin(p.x*1.9 - t*0.6)) * 0.5
             + vn(p*3.0 + t*0.25) * 0.8; }
      void main(){
        float dist = length(vV);
        vec3 V = vV / max(dist, 1e-4);
        float e = 0.06;
        float h0 = hgt(vW.xz), hx = hgt(vW.xz + vec2(e, 0.0)), hz = hgt(vW.xz + vec2(0.0, e));
        float amp = 0.029 / (1.0 + dist * 0.06);
        vec4 wave = waves(vW.xz,vW.y);
        vec2 slope = (vec2(hx,hz)-h0) * (amp/e) + 1.28*wave.xy;
        vec3 n = normalize(vec3(-slope.x,1.,-slope.y));
        float ndv = min(1., abs(dot(n, V)));
        float fres = 0.04 + 0.96 * pow(1.0 - ndv, 4.0);
        float left = power(vW), gloom = 1.;
        if (uDark.w > 0.0) gloom = dark(vW, true);
        vec3 lit = (vLight * left + .6 * lamp(vW, n)) * gloom;
        // what the surface mirrors: the bright ceiling, broken up by the ripples
        vec3 R = reflect(-V, n);
        float sparkle = pow(max(0.0, R.y), 24.0) * (0.5 + vn(vW.xz * 9.0 + uTime) );
        vec3 refl = lit * (0.55 + 0.6 * vn(R.xz * 3.0 + vW.xz * 0.4)) + lit * sparkle * 0.9;
        vec3 body = uWaterTint * lit * 0.35;
        vec3 col = mix(body, refl, fres);
        float alpha = mix(0.27, 0.96, fres);
        int slot = mirrorAt(vW.y);
        if (slot >= 0 && V.y > 0.) {
          vec3 tilt = (viewMatrix * vec4(n.x, 0., n.z, 0.)).xyz;
          vec2 ripple = tilt.xy;
          ripple.y += .48*(h0-.38) + wave.z*1.6 + tilt.z;
          vec3 surface = mirror(slot, ripple * vec2(.18,.12), .35 + .024*min(dist,38.));
          float f = .085 + .87 * pow(1.-clamp(ndv,0.,1.), 4.);
          alpha = .23 + .75 * f;
          col = mix(uWaterTint * lit * .19, surface, min(1., f/alpha));
        }
        if (V.y < 0.0) {
          // From below the bright window overhead closes into internal
          // reflection around 49 degrees, broken up by the same slopes.
          float window = smoothstep(.60,.71,ndv);
          col = mix(uWaterTint*lit*.47, lit, .12 + .5*window + .2*vn(vW.xz*4. + uTime*.6));
          alpha = mix(.94,.32,window);
        }
        // Backlit crests still read against a dark pool when the lens
        // looks straight down and there is little reflected ceiling.
        float crest = smoothstep(.015,.14,wave.z);
        col += lit * (.55 + 1.1*sparkle) * min(.58,length(wave.xy)) * (.17+fres);
        col += lit * vec3(.16,.34,.36) * crest;
        if (wave.a > .035) {
          // A sheet of tiny bubbles tears into filaments and holes as
          // the air escapes. Warp the pattern with the passing wave.
          vec2 q = vW.xz + .045*wave.xy + .024*sin(vW.zx*9.+uTime*1.6);
          q += .042*vec2(vn(q*8.+uTime*.37),vn(q.yx*11.-uTime*.29));
          float lace = abs(2.*vn(q*15.)-1.);
          float grain = vn(q*105.);
          float air = .43*vn(q*6.) + .36*(1.-lace) + .21*vn(q*42.) + .12*grain;
          float foam = .86*smoothstep(.71,1.,air+.38*wave.a)*smoothstep(.035,.38,wave.a);
          vec3 white = lit*vec3(.66,.93,1.)*(.44+.66*grain+.42*air+.27*crest);
          col = mix(col,white,foam);
          alpha = mix(alpha,.98,foam);
        }
        // over the way out the water is lit from far below: it glows, and still lets you see down
        if (glowIn(vW, 0.02) >= 0.0) {
          float sh = 0.85 + 0.15 * vn(vW.xz * 3.0 + uTime * 0.4);
          col = mix(col, uGlowCol * (V.y < 0.0 ? 0.5 : 0.16) * sh, V.y < 0.0 ? 0.6 : 0.3);
          alpha = V.y < 0.0 ? alpha : min(alpha, 0.45);
        }
        gl_FragColor = vec4(inHaze(col, vW, dist, left * gloom), alpha);
      }`,
  });
}

export function applyLook(level, world, tex) {
  const k = LOOK[level];
  const u = world.uniforms;
  u.uTex.value = tex.color; u.uSurface.value = tex.surface; u.uLevel.value = level;
  u.uPolished.value = SURFACES[level].polished;
  u.uScale.value = scales(level).map((s) => new THREE.Vector2(s, s));
  u.uFogCol.value.set(...k.fogCol); u.uFogDen.value = k.fogDen;
  u.uFlickCol.value.set(...k.flickCol);
  u.uBase.value = k.baseboard; u.uBaseCol.value.set(...k.baseCol);
  u.uWaterTint.value.set(...k.waterTint);
  u.uSky.value.set(...k.sky); u.uHorizon.value.set(...k.horizon);
  u.uFarCol.value.set(...k.clear);   // far away it all goes the colour of the background
}

// Instanced assemblies share the bake, blackouts, creature and fog with the architecture.
// `holds`: the shapes of the climbing holds (instances.js), which take the place of the vertices; `split`: only those
// further from the lens than CLOSE (1), or only those nearer (-1). `far`: boxes with no chamfer and only the three sides that face the lens.
export const CLOSE = 3.5;   // (m)
export function makeDetailMaterial(uniforms, { curved, glass = false, leaf, holds, ball, split = 0, far = false }) {
  return new THREE.ShaderMaterial({
    uniforms: holds ? { ...uniforms, uShapes: { value: holds } } : uniforms,
    transparent: glass, depthWrite: !glass, side: leaf || holds || far ? THREE.DoubleSide : THREE.FrontSide,
    polygonOffset: glass, polygonOffsetFactor: -1, polygonOffsetUnits: -2,   // (paint lies on its floor)
    vertexShader: /* glsl */ `
      attribute vec3 aOrigin, aSize;
      attribute vec4 aRotation, aFinish, aLight, aIncident;
      varying vec3 vW, vN, vP, vLocal;
      varying vec4 vFinish, vLight, vIncident, vSize;
      ${holds ? 'uniform highp sampler2D uShapes;' : ''}
      vec3 rotatePart(vec3 p){
        vec3 t = 2. * cross(aRotation.xyz, p);
        return p + aRotation.w * t + cross(aRotation.xyz, t);
      }
      void main(){
        vec3 s = aSize;
        ${holds ? `
        int kind = 2 * int(aFinish.a - 9.5);
        vec3 at = texelFetch(uShapes, ivec2(gl_VertexID, kind), 0).xyz, facing = texelFetch(uShapes, ivec2(gl_VertexID, kind + 1), 0).xyz;
        vP = at * s; vLocal = at;
        vW = aOrigin + rotatePart(vP);
        vN = rotatePart(normalize(facing / s));` : far ? `
        vec3 eye = cameraPosition - aOrigin, t = 2. * cross(eye, aRotation.xyz);   // (as the box sees it)
        eye += aRotation.w * t + cross(t, aRotation.xyz);
        vec3 facing = step(0., eye) * 2. - 1.;
        vP = position * facing * s;
        vLocal = position * facing * 2.;
        vW = aOrigin + rotatePart(vP);
        vN = rotatePart(floor(aFinish.a + .5) == 3. ? normal * facing + .26 * vLocal : normal * facing);` : `
        float bevel = ${curved ? '0.0' : 'min(floor(aFinish.a + .5) == 3. ? .042 : .009, min(s.x, min(s.y, s.z)) * .19)'};
        vP = position * (s - 2.0 * bevel) + normal * bevel;
        vLocal = vP * (2. / s);
        vW = aOrigin + rotatePart(vP);
        vN = rotatePart(floor(aFinish.a + .5) == 3. ? normal + .26 * vLocal : normalize(normal / s));${ball ? `
        // (a ball gives a little where it lies: its underside is flat, not round)
        if (aFinish.a > 19.5 && aFinish.a < 25.5) vW.y = max(vW.y, aOrigin.y - aSize.y * .472);` : ''}`}
        vFinish = aFinish; vLight = aLight; vIncident = aIncident;
        vSize = vec4(aSize, fract(dot(aOrigin, vec3(3.17, 5.39, 7.43))) * 9.);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        ${split ? `if (distance(cameraPosition, aOrigin) ${split > 0 ? '<' : '>='} ${CLOSE.toFixed(1)}) gl_Position = vec4(2., 2., 2., 1.);` : ''}
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uFlickCol; uniform float uFlick, uTime, uBoards;
      uniform vec4 uDark; uniform float uDarkR; uniform vec3 uFeet[${NFEET}];
      varying vec3 vW, vN, vP, vLocal;
      varying vec4 vFinish, vLight, vIncident, vSize;
      ${COMMON}
      ${DARK}
      ${HAZE}
      ${LAMPLIGHT}
      void main(){
        vec3 V = cameraPosition - vW;
        float dist = length(V);
        V /= max(.001, dist);
        vec3 N = normalize(vN)${far ? '' : ' * (gl_FrontFacing ? 1. : -1.)'};
        vec3 light = (vLight.rgb + uFlickCol * vLight.a * uFlick);
        float left = power(vW, floor(vFinish.w + .5) == 4. ? .4 : 1.);
        if (uDark.w > 0.) left *= dark(vW, true);
        light *= left;
        float mat = floor(vFinish.w + .5);
        // (a long thing has more light at one end than at the other: see "graded" in details.js)
        light *= 1. + (vFinish.w - mat) / .45 * (vSize.y >= max(vSize.x, vSize.z) ? vLocal.y : vSize.z > vSize.x ? vLocal.z : vLocal.x);
        vec3 color = vFinish.rgb;
        vec2 p = vec2(vP.x + vP.z, vP.y - vP.z);
        float noise = vn(p * 180.);
        if (mat == 1.) {
          // The grain runs the long way of the piece, whichever that is, and no two are cut from the same place
          p = vSize.y >= max(vSize.x, vSize.z) ? vec2(vP.y, vP.x - vP.z) : vSize.z > vSize.x ? vec2(vP.z, vP.x - vP.y) : vec2(vP.x, vP.y - vP.z);
          vec2 g = vec2(p.x*3.1 + vSize.w, p.y*105. + vn(p*vec2(2.3,11.) + vSize.w)*3.);
          float grain = mix(.6*vn(g) + .4*vn(g*vec2(.9,.31)), .5, smoothstep(.5, 1.6, fwidth(p.y)*105.));
          color *= .71 + .54 * grain;
          // Pale scratches in the varnish at shoe height.
          float wear = (1. - smoothstep(.06,.24,vW.y - vIncident.w)) * smoothstep(.64,.86,grain*.72 + noise*.28);
          color = mix(color, vec3(.32,.23,.15), .52 * wear);
        }
        if (mat == 6.) color *= .63 + .27 * vn(vec2(190.*vP.x, 3.*vP.y)) + .44*smoothstep(-.5,.4,vP.y);
        if (mat == 3.) {
          // A welt follows the perimeter of each upholstered face.
          vec3 a = abs(vLocal);
          float border = max(min(a.x,a.y),min(max(a.x,a.y),a.z));
          float seam = abs(border - .91);
          float stitch = smoothstep(.003,.031,seam);
          color *= (.7 + .44*noise + .13*vn(p*18.)) * (.68 + .32*stitch);
        }
        if (mat == 26.) {
          // A split-flap board: rows of blank leaves, each hinged across the middle. Every so often a row turns over, from one
          // end to the other, to another blank.
          vec2 q = vec2(vP.x / .105, vP.y / .19), id = floor(q), f = fract(q), wide = fwidth(q);
          float fine = 1. - smoothstep(.25, .8, max(wide.x, wide.y)), row = h21(vec2(id.y, floor(vSize.w * 40.))), t = uTime * (.045 + .03 * row) + row * 17.;
          float at = fract(t) * 60. - (id.x + vSize.x * 5.) * .22 - 4. * row, on = max(step(0., at) * step(at, 1.1), uBoards * step(.35, h21(id + floor(uTime * 3.))));
          float turn = on * fract(uTime * 9. + h21(id) * 7.);
          float gap = smoothstep(.02, .06, min(f.x, 1. - f.x)) * smoothstep(.03, .08, min(f.y, 1. - f.y)), hinge = smoothstep(.012, .03, abs(f.y - .5));
          float leaf = (.75 + .5 * h21(id * 1.7 + 3.)) * (f.y > .5 ? 1.12 : .92);
          leaf = mix(leaf, 2.6 * (1. - turn) + .3, on * step(abs(f.y - .5), .5 * abs(cos(turn * 3.14159))));
          color = mix(vec3(.018), vec3(.012) + vec3(.026) * leaf * gap * hinge, fine);
          light *= 1.7;
        }
        if (mat == 7.) {
          // Break up a stack of books into cloth spines, grooves and foil bands.
          float x = vP.x * 23., id = floor(x), q = h21(vec2(id,vFinish.g));
          float band = abs(abs(vP.y) - .064);
          vec3 binding = mix(color, color.brg, q*.68) * (.55 + .55*q);
          binding *= .5 + .5*smoothstep(.0,.11,fract(x));
          if (band < .004 && q > .4) binding = vec3(.54,.39,.2);
          color = mix(binding, color, smoothstep(.3,1.2,fwidth(x)));
        }
        ${holds ? `
        // Cast resin with sand in it: chalk packed into whatever faces up, black rubber where feet
        // have been, a steel bolt in the middle.
        float grit = vn(vLocal.xy * 41. + vW.xz * 3.) * .5 + h21(floor(vP.xy * 1400.) + floor(vP.z * 900.)) * .5;
        float used = vn(vW.xz * .9 + vW.y * .7) * .6 + vn(vec2(vW.x + vW.z, vW.y) * 2.3) * .5;
        // (no two holds of a route the same: poured at another time, one faded more than the next)
        float own = h21(vec2(vSize.w, vSize.x * 71.));
        color *= (.86 + .34 * grit + .1 * vn(vW.xy * 1.7 + vW.z)) * (1.04 + .34 * own);
        color = mix(color, vec3(dot(color, vec3(.3,.55,.15))), .22 * smoothstep(.55, 1., own));
        color = mix(color, vec3(.62,.61,.57), clamp(smoothstep(.15,.9,N.y) * (used * 1.25 - .28) * (.55 + .6*noise), 0., .66));
        // chalk rubbed into the face of it where hands close over, in grains
        color = mix(color, vec3(.66,.65,.61), smoothstep(.5,.92,vLocal.z) * smoothstep(.42,.72,vn(vP.xy * 38. + vSize.w * 9.) * .7 + grit * .3) * .5);
        float sole = smoothstep(.55,.8,vn(vP.xy * 60. + vW.yx * 7.)) * smoothstep(.62,.4,used);
        color *= 1. - .5 * sole;
        float r = length(vP.xy - vec2(0., mat == 10. ? .012 : 0.)), size = mat == 16. || mat == 11. ? .0055 : .0085;
        if (vLocal.z > .25 && mat != 14.) {
          if (r < size) { color = vec3(.33,.34,.34) * (r < size * .5 ? .25 : 1.); mat = 2.; }
          else if (r < size * 1.5) color *= .3;
        }
        if (mat == 15.) color = mix(color * (.8 + .3 * vn(vec2(vP.x*9.,vP.y*120.))), color, step(.5, noise));
        if (mat > 2.5) mat = 0.;` : ''}
        float spec_pebble = 0.;
        ${ball ? `
        // Panels, seams, the grain of what each is made of, and what each has been through, in the ball's own frame.
        vec3 b = normalize(vP);
        float seam = 1., which = mat;
        // (a face of the cube round it, for what is spread evenly over a ball)
        vec3 ab = abs(b); float major = max(ab.x, max(ab.y, ab.z));
        vec2 face = (major == ab.x ? b.yz : major == ab.y ? b.zx : b.xy) / major;
        float scuff = smoothstep(.58, .82, vn(b.xy * 4.3 + b.z * 3.1 + vSize.w)) * (.45 + .55 * vn(b.yz * 31. + b.x * 17.));
        if (mat == 20.) {   // twelve black pentagons and twenty white hexagons, sewn: the white gone grey
          const float g = 1.618034;
          vec3 a = abs(b);
          float pent = max(max(dot(a, vec3(0.,1.,g)), dot(a, vec3(1.,g,0.))), dot(a, vec3(g,0.,1.))) * (.9742 / sqrt(1. + g*g));
          float best = pent, next = -1.;
          // (the hexagons: and, where one lies across a plane of symmetry from another, that one too, so that there is a seam between them)
          vec3 hex[7] = vec3[7](vec3(1.), vec3(1./g,0.,g), vec3(g,1./g,0.), vec3(0.,g,1./g), vec3(-1./g,0.,g), vec3(g,-1./g,0.), vec3(0.,g,-1./g));
          for (int k = 0; k < 7; k++) { float d = dot(a, hex[k]) / 1.7320508; if (d > best) { next = best; best = d; } else next = max(next, d); }
          color = best == pent ? vec3(.024) : color * (.93 + .09 * vn(face * 26.));
          seam = smoothstep(.0012, .0075, best - next);
          color = mix(color, vec3(.2, .17, .12), scuff * .34);
        } else if (mat == 21.) {   // eight, pebbled all over, the black channels sunk between them
          float c = abs(b.x*b.x*1.55 - .42);
          float d = min(min(abs(b.y), abs(b.z)), c);
          seam = smoothstep(.014, .03, d);
          vec2 q = face * 30.; float fine = 1. - smoothstep(.25, .75, max(fwidth(q.x), fwidth(q.y)));
          vec2 cell = fract(q + vec2(.5 * step(1., mod(q.y, 2.)), 0.)) - .5;
          float pebble = smoothstep(.46, .16, length(cell));
          color *= .9 + .2 * vn(face * 7. + b.z) + (pebble - .45) * .28 * fine;
          spec_pebble = pebble * fine;
          color = mix(color, vec3(.2, .11, .06), scuff * .45);
        } else if (mat == 22.) {   // felt, and one line that wanders all the way round
          float a = atan(b.z, b.x), line = abs(b.y - .44 * sin(2. * a));
          color *= .8 + .4 * vn(face * 46.) + .14 * (noise - .5);
          color = mix(vec3(.62,.62,.55), color, smoothstep(.05,.09,line));
          color = mix(color, color * vec3(.75, .72, .6), scuff * .6);
        } else if (mat == 23.) {   // eighteen strips of leather in six threes
          vec3 a = abs(b); float m = max(a.x, max(a.y, a.z)); vec2 q = m == a.x ? b.yz : m == a.y ? b.zx : b.xy;
          seam = smoothstep(.0,.025,abs(abs(q.x / m) - .34)) * smoothstep(.0,.03,min(abs(a.x-a.y), min(abs(a.y-a.z),abs(a.x-a.z))) + (m > .7 ? .02 : 0.));
          color *= .9 + .16 * vn(face * 34.);
          color = mix(color, vec3(.3, .25, .18), scuff * .4);
        } else if (mat == 24.) {   // a heavy ball of hide in four, sewn with thick thread
          seam = smoothstep(.01,.028,abs(b.y)) * smoothstep(.01,.028,abs(b.x));
          float along = abs(b.y) < abs(b.x) ? atan(b.x, b.z) : atan(b.y, b.z), near = min(abs(b.y), abs(b.x));
          color = mix(color, vec3(.5, .42, .28), smoothstep(.026, .032, near) * smoothstep(.062, .056, near) * step(.45, fract(along * 17.)) * .75);
          color *= .72 + .3 * vn(face * 18.) + .2 * vn(face * 61.);
          color = mix(color, vec3(.2, .13, .08), scuff * .5);
        } else if (mat == 25.) {   // a house ball: clouded, three holes, scored
          color *= .72 + .5 * vn(b.xy * 5. + b.z * 7.) + .12 * vn(b.zy * 19.);
          float holes = max(max(smoothstep(.9955, .9967, dot(b, normalize(vec3(.02, .93, .37)))), smoothstep(.9962, .9973, dot(b, normalize(vec3(.19, .98, .02))))), smoothstep(.9962, .9973, dot(b, normalize(vec3(-.19, .98, .03)))));
          color = mix(color, vec3(.008), holes);
          color = mix(color, color * 1.7 + .02, scuff * .3);
        }
        else color *= .8 + .5 * vn(b.xy * 9. + b.z * 5.);
        color *= (.28 + .72 * seam) * (.78 + .26 * vn(b.xz * 6. + b.y * 4.));
        if (mat == 25.) mat = 2.;` : ''}
        float rim = pow(1. - clamp(dot(N,V),0.,1.), 4.);
        vec3 R = reflect(-V,N);
        float strip = pow(max(R.y,0.), 12.) + .31 * pow(abs(R.z), 22.);
        float strength = min(1., length(vIncident.xyz));
        vec3 L = vIncident.xyz / max(.01, length(vIncident.xyz));
        float spec = pow(max(dot(L,R),0.), mat == 2. ? 19. : 8.) * strength;
        spec = (mat == 2. ? .157 : .028) * (.1 + strip*.72 + rim + spec*1.35) * (1. + 1.6 * spec_pebble);
        float shading = .59 + .25*N.y + .5*strength*max(0.,dot(N,L));
        float contact = mix(.46,1.,smoothstep(-.04,.55,vW.y - vIncident.w));
        vec3 beam = lamp(vW, N);
        if(uDark.w > 0.) beam *= dark(vW, true);
        vec3 col = light * (color * shading * (.91 + .14 * noise) + spec) * contact;
        col += beam * (color * (.91 + .14 * noise) + (mat == 2. ? .12 : .02) * pow(max(dot(N,V),0.), 40.));
        if(mat == 4.) col = color * min(vec3(2.4), light * 3.9);
        float alpha = 1.;
        if(mat == 5.) {
          // A shallow reflection from the dirty inner face of a pane.
          float streak = vn(vec2(7.*(vW.x+vW.z),.74*vW.y));
          float band = smoothstep(.91,1.,sin(14.*R.y + 2.*R.x));
          col = light * (color * (.39 + .81*streak) + .29*band + .42*rim) + beam * (color * .5 * streak + .1);
          alpha = .085 + .48*rim + .069*streak;
        }
        ${glass ? `
        if (mat == 8.) {   // a painted line, trodden through to the floor in places
          float tread = .62*vn(vW.xz*3.1) + .38*vn(vW.xz*23.);
          col = light * vFinish.rgb * (.62 + .26*vn(vW.xz*61.)) + beam * vFinish.rgb;
          alpha = .9 * smoothstep(.16,.42,tread + .24*vn(vW.xz*127.)) * (.72 + .28*vn(vW.xz*.7));
        }
        if (mat == 27.) {   // where something stood or hung: hardly more than a shade paler than what is round it, or darker (its dust)
          vec3 e = .5 * vSize.xyz - abs(vP); float inner = e.x + e.y + e.z - min(e.x, min(e.y, e.z)) - max(e.x, max(e.y, e.z));
          bool pale = vFinish.g > .3; vec3 S = vSize.xyz; float across = S.x + S.y + S.z - min(S.x, min(S.y, S.z)) - max(S.x, max(S.y, S.z));
          col = light * vFinish.rgb * .8 + beam * vFinish.rgb;
          alpha = (pale ? .2 : .42) * smoothstep(0., min(pale ? .025 : .035, .2 * across), inner) * (.62 + .5 * vn((vW.xz + vW.y) * 7.) + .25 * vn((vW.xz - vW.y) * 90.) - .12);
          if (!pale && max(S.x, max(S.y, S.z)) < .35) alpha = .5 * smoothstep(1., .55, length(step(.004, S) * vP * 2. / S)) * (.7 + .4 * vn((vW.xz + vW.y) * 60.));   // (a foot, of a desk or of somebody; a ball)
        }
        if (mat == 9.) {   // netting: knotted string, square on
          vec2 q = abs(fract(vec2(vP.x,vP.y) / .11) - .5), wide = fwidth(vec2(vP.x,vP.y) / .11);
          float cord = max(smoothstep(.5 - .035 - wide.x, .5 - .02, q.x), smoothstep(.5 - .035 - wide.y, .5 - .02, q.y));
          col = light * vFinish.rgb * .8 + beam * vFinish.rgb;
          alpha = mix(cord, .12, smoothstep(.25,.7,max(wide.x,wide.y))) * .9;
        }` : ''}
        gl_FragColor = vec4(inHaze(col, vW, dist, left), alpha);
      }`,
  });
}
