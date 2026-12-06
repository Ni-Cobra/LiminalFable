import * as THREE from 'three';
import { UV_SCALE, NL } from './textures.js';

// sky: colour the SKY layer glows with by itself (black = it is an ordinary lit surface);
// horizon: what that sky fades to with distance
export const LOOK = [
  { // carpet level
    fogCol: [0.5, 0.44, 0.26], fogDen: 0.0156, clear: [0.05, 0.043, 0.026],
    flickCol: [1.0, 0.93, 0.72], baseboard: 1, baseCol: [0.07, 0.05, 0.03], gloss: 0.03,
    waterTint: [0.3, 0.7, 0.7], exposure: 1.0, grain: 0.06, tint: [1.02, 1.0, 0.92], bloom: 0.6,
    sky: [0, 0, 0], horizon: [0, 0, 0],
  },
  { // tile level
    fogCol: [0.62, 0.78, 0.82], fogDen: 0.0138, clear: [0.06, 0.075, 0.08],
    flickCol: [0.9, 1.0, 1.1], baseboard: 0, baseCol: [0, 0, 0], gloss: 0.3,
    waterTint: [0.16, 0.62, 0.66], exposure: 1.05, grain: 0.03, tint: [0.97, 1.0, 1.03], bloom: 0.7,
    sky: [0, 0, 0], horizon: [0, 0, 0],
  },
  { // the mall after hours
    fogCol: [0.7, 0.67, 0.6], fogDen: 0.0108, clear: [0.08, 0.076, 0.068],
    flickCol: [1.0, 0.92, 0.8], baseboard: 1, baseCol: [0.1, 0.095, 0.09], gloss: 0.4,
    waterTint: [0.25, 0.75, 0.78], exposure: 1.0, grain: 0.045, tint: [1.02, 1.0, 0.96], bloom: 0.8,
    sky: [0, 0, 0], horizon: [0, 0, 0],
  },
  { // the estate
    fogCol: [0.5, 0.55, 0.78], fogDen: 0.0102, clear: [0.03, 0.04, 0.085],
    flickCol: [0.75, 0.85, 1.0], baseboard: 0, baseCol: [0, 0, 0], gloss: 0.08,
    waterTint: [0.2, 0.5, 0.6], exposure: 1.1, grain: 0.07, tint: [0.97, 0.99, 1.05], bloom: 0.9,
    sky: [0.2, 0.24, 0.44], horizon: [0.03, 0.04, 0.085],
  },
];

// Distance: whatever the level's own fog leaves, the world melts into the background colour
// (`clear`) between these two distances (m). Blocks stream in 5 around yours, so the loaded
// world reaches at least 120 m along an axis; past FAR[1] nothing is drawn but that colour, and its
// edge (blocks still arriving, the void beyond) is never seen.
export const FAR = [66, 110];
const FARFOG = /* glsl */ `
uniform vec3 uFarCol; uniform vec2 uFar;
float farFog(float dist){ return smoothstep(uFar.x, uFar.y, dist); }
`;
const farUniforms = () => ({ uFarCol: { value: new THREE.Vector3() }, uFar: { value: new THREE.Vector2(...FAR) } });

// The darkness the thing carries: a soft-edged ball around its body, and a smaller one where
// each foot holds on. 1 = untouched, down to almost nothing.
export const NFEET = 12;
const DARK = /* glsl */ `
float dark(vec3 p, bool feet){
  float k = (1.0 - smoothstep(uDarkR * 0.25, uDarkR, length(p - uDark.xyz))) * 0.95;
  if (feet) for (int i = 0; i < ${NFEET}; i++) k = max(k, (1.0 - smoothstep(0.2, 1.7, length(p - uFeet[i]))) * 0.85);
  return 1.0 - uDark.w * k;
}
`;

// The way out of the baths: the bottom of its pool is pure light. Up to two pools at a time (xz of
// the centre, the floor, the half width; w = 0: none) and how deep they are; the shaft walls go
// white as they near the bottom. uMilk (0..1): how far into the white the eye is (under water in
// that pool): the water itself goes white around you.
export const NGLOW = 2;
const GLOW = /* glsl */ `
uniform vec4 uGlow[${NGLOW}]; uniform float uGlowD; uniform vec3 uGlowCol; uniform float uMilk;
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

const COMMON = /* glsl */ `
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float caustic(vec2 p, float t){
  vec2 q = p*1.7;
  float a = sin(q.x*1.3 + t*0.9 + sin(q.y*1.7 + t*0.6)*1.6);
  float b = sin(q.y*1.5 - t*0.8 + sin(q.x*2.1 - t*0.5)*1.6);
  float c = sin((q.x+q.y)*1.1 + t*0.7 + sin((q.x-q.y)*0.9)*1.2);
  return pow(max(0.0, (a+b+c)/3.0*0.5+0.5), 5.0)*2.4;
}
`;

export function makeWorldMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTex: { value: null },
      uScale: { value: UV_SCALE[0].map((s) => new THREE.Vector2(s, s)) },
      uSky: { value: new THREE.Vector3() }, uHorizon: { value: new THREE.Vector3() },
      uFogCol: { value: new THREE.Vector3() }, uFogDen: { value: 0.03 },
      uFlick: { value: 1 }, uFlickCol: { value: new THREE.Vector3() },
      uBase: { value: 1 }, uBaseCol: { value: new THREE.Vector3() },
      uWaterTint: { value: new THREE.Vector3() }, uGloss: { value: 0 },
      uTime: { value: 0 },
      uPanic: { value: new THREE.Vector4(0, 0, 0, 0.5) },   // x: amount, yz: which parts are out right now, w: how much of the place
      // the thing: the light dies around its body (xyz, w: how much) and under each of its feet
      uDark: { value: new THREE.Vector4(0, 0, 0, 0) }, uDarkR: { value: 8 },
      uFeet: { value: Array.from({ length: NFEET }, () => new THREE.Vector3(0, -1e4, 0)) },
      ...farUniforms(), ...glowUniforms(),
    },
    vertexShader: /* glsl */ `
      attribute vec4 aLight; attribute vec4 aInfo;
      varying vec4 vLight; varying vec4 vInfo; varying vec3 vW; varying vec3 vV;
      void main(){
        vLight = aLight; vInfo = aInfo; vW = position;
        vV = cameraPosition - position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      precision highp float; precision highp sampler2DArray;
      uniform sampler2DArray uTex; uniform vec2 uScale[${NL}]; uniform vec3 uSky; uniform vec3 uHorizon;
      uniform vec3 uFogCol; uniform float uFogDen; uniform float uFlick; uniform vec3 uFlickCol;
      uniform float uBase; uniform vec3 uBaseCol; uniform vec3 uWaterTint; uniform float uGloss; uniform float uTime; uniform vec4 uPanic;
      uniform vec4 uDark; uniform float uDarkR; uniform vec3 uFeet[${NFEET}];
      varying vec4 vLight; varying vec4 vInfo; varying vec3 vW; varying vec3 vV;
      ${COMMON}
      ${DARK}
      ${FARFOG}
      ${GLOW}
      void main(){
        float code = floor(vInfo.x + 0.5);
        float layer = floor(code / 4.0 + 0.01);
        float axis = code - layer * 4.0;
        int li = int(layer);
        vec2 uv = axis < 0.5 ? vW.xz : (axis < 1.5 ? vec2(vW.z, vW.y) : vec2(vW.x, vW.y));
        vec2 tuv = uv * uScale[li];
        if (li == 8) tuv = vec2(uv.x, vInfo.y / 2.1);
        vec3 alb = texture(uTex, vec3(tuv, layer)).rgb;
        float gl = (li == 14 || li == 16) ? 0.0 : layer;   // paint on the ground weathers with the ground
        float g = vn(uv * 0.37 + gl * 7.3) * 0.6 + vn(uv * 1.9 + 3.1) * 0.4;
        if (li != 15) alb *= 0.84 + 0.26 * g;
        float wallish = step(0.5, axis);
        if (wallish > 0.5 && uBase > 0.5 && li != 8 && vInfo.y < 0.1) alb = uBaseCol * (0.8 + 0.4 * g);
        vec3 light = vLight.rgb + uFlickCol * vLight.a * uFlick;
        if (uPanic.x > 0.0) {   // something is after you: whole stretches of the lighting drop out and come back
          float cut = smoothstep(uPanic.w - 0.06, uPanic.w + 0.06, vn(vW.xz * 0.05 + uPanic.yz));
          light *= mix(1.0, mix(0.22, 1.0, cut), uPanic.x);
        }
        if (uDark.w > 0.0) light *= dark(vW, true);
        // deep under water the light from above gives out, a little more every metre past the
        // first few (a lamp down there still glows, dimmed by the water it shines through)
        float wdep = vInfo.w - vW.y;
        if (wdep > 2.5) light *= exp(-(wdep - 2.5) * (li == 15 ? 0.035 : 0.2));
        float ao = 1.0;
        if (wallish > 0.5) ao = mix(0.66, 1.0, smoothstep(0.0, 0.5, vInfo.y)) * mix(0.72, 1.0, smoothstep(0.0, 0.4, vInfo.z));
        bool sky = li == 11 && uSky.r + uSky.g + uSky.b > 0.0;   // a ceiling that passes for a sky gives its own light
        vec3 col = alb * light * ao;
        if (sky) col = alb * uSky;
        float dist = length(vV);
        vec3 V = vV / max(dist, 1e-4);
        float ndv = axis < 0.5 ? abs(V.y) : (axis < 1.5 ? abs(V.x) : abs(V.z));
        float lum = dot(light, vec3(0.3, 0.5, 0.2));
        vec3 fogc = uFogCol * (0.04 + min(lum, 1.3) * 0.75);
        if (sky) fogc = uHorizon;
        else if (li != 15) col += fogc * uGloss * pow(1.0 - ndv, 4.0) * ao;
        float wl = vInfo.w;
        if (vW.y < wl) {
          float dep = wl - vW.y;
          vec2 cp = axis < 0.5 ? vW.xz : vW.xz + vW.y * 0.7;
          col *= mix(vec3(1.0), uWaterTint, 1.0 - exp(-dep * 1.6));
          col += col * caustic(cp, uTime) * exp(-dep * 0.5) * 0.9;
        }
        fogc = mix(fogc, uGlowCol * 0.25, uMilk);
        float f = 1.0 - exp(-pow(dist * uFogDen, 2.0));
        col = mix(col, fogc, f);
        // the bottom of the way out is nothing but light, and it shines through the water
        float gw = glow(vW);
        if (gw > 0.0) col = mix(col, uGlowCol, gw * (1.0 - 0.5 * f));
        col = mix(col, uFarCol, farFog(dist));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

export function makeWaterMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {
      uFogCol: { value: new THREE.Vector3() }, uFogDen: { value: 0.03 }, uTime: { value: 0 },
      uWaterTint: { value: new THREE.Vector3() },
      uDark: { value: new THREE.Vector4(0, 0, 0, 0) }, uDarkR: { value: 8 },
      uFeet: { value: Array.from({ length: NFEET }, () => new THREE.Vector3(0, -1e4, 0)) },
      ...farUniforms(), ...glowUniforms(),
    },
    vertexShader: /* glsl */ `
      attribute vec3 aLight;
      varying vec3 vLight; varying vec3 vW; varying vec3 vV;
      void main(){ vLight = aLight; vW = position; vV = cameraPosition - position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uFogCol; uniform float uFogDen; uniform float uTime; uniform vec3 uWaterTint;
      uniform vec4 uDark; uniform float uDarkR; uniform vec3 uFeet[${NFEET}];
      varying vec3 vLight; varying vec3 vW; varying vec3 vV;
      ${COMMON}
      ${DARK}
      ${FARFOG}
      ${GLOW}
      float hgt(vec2 p){ float t = uTime;
        return sin(p.x*2.1 + t*1.1 + sin(p.y*1.3 + t*0.7)) * 0.5 + sin(p.y*2.7 - t*0.9 + sin(p.x*1.9 - t*0.6)) * 0.5
             + vn(p*3.0 + t*0.25) * 0.8; }
      void main(){
        float dist = length(vV);
        vec3 V = vV / max(dist, 1e-4);
        float e = 0.06;
        float h0 = hgt(vW.xz), hx = hgt(vW.xz + vec2(e, 0.0)), hz = hgt(vW.xz + vec2(0.0, e));
        float amp = 0.035 / (1.0 + dist * 0.06);
        vec3 n = normalize(vec3(-(hx - h0) / e * amp, 1.0, -(hz - h0) / e * amp));
        float ndv = abs(dot(n, V));
        float fres = 0.04 + 0.96 * pow(1.0 - ndv, 4.0);
        vec3 lit = vLight;
        if (uDark.w > 0.0) lit *= dark(vW, false);
        float lum = dot(lit, vec3(0.3, 0.5, 0.2));
        vec3 fogc = uFogCol * (0.04 + min(lum, 1.3) * 0.75);
        // what the surface mirrors: the bright ceiling, broken up by the ripples
        vec3 R = reflect(-V, n);
        float sparkle = pow(max(0.0, R.y), 24.0) * (0.5 + vn(vW.xz * 9.0 + uTime) );
        vec3 refl = lit * (0.55 + 0.6 * vn(R.xz * 3.0 + vW.xz * 0.4)) + lit * sparkle * 0.9;
        vec3 body = uWaterTint * lit * 0.35;
        vec3 col = mix(body, refl, fres);
        float alpha = mix(0.3, 0.92, fres);
        if (V.y < 0.0) { col = mix(uWaterTint * lit * 0.8, lit, 0.25 + 0.3 * vn(vW.xz * 4.0 + uTime * 0.6)); alpha = 0.55; }
        // over the way out the water is lit from far below: it glows, and still lets you see down
        if (glowIn(vW, 0.02) >= 0.0) {
          float sh = 0.85 + 0.15 * vn(vW.xz * 3.0 + uTime * 0.4);
          col = mix(col, uGlowCol * (V.y < 0.0 ? 0.5 : 0.16) * sh, V.y < 0.0 ? 0.6 : 0.3);
          alpha = V.y < 0.0 ? alpha : min(alpha, 0.45);
        }
        fogc = mix(fogc, uGlowCol * 0.25, uMilk);
        float f = 1.0 - exp(-pow(dist * uFogDen, 2.0));
        col = mix(col, fogc, f);
        col = mix(col, uFarCol, farFog(dist));
        gl_FragColor = vec4(col, alpha);
      }`,
  });
}

export function applyLook(level, world, water, tex) {
  const k = LOOK[level];
  const u = world.uniforms;
  u.uTex.value = tex;
  u.uScale.value = UV_SCALE[level].map((s) => new THREE.Vector2(s, s));
  u.uFogCol.value.set(...k.fogCol); u.uFogDen.value = k.fogDen;
  u.uFlickCol.value.set(...k.flickCol);
  u.uBase.value = k.baseboard; u.uBaseCol.value.set(...k.baseCol);
  u.uWaterTint.value.set(...k.waterTint); u.uGloss.value = k.gloss;
  u.uSky.value.set(...k.sky); u.uHorizon.value.set(...k.horizon);
  u.uFarCol.value.set(...k.clear);   // far away it all goes the colour of the background
  const w = water.uniforms;
  w.uFogCol.value.set(...k.fogCol); w.uFogDen.value = k.fogDen; w.uWaterTint.value.set(...k.waterTint);
  w.uFarCol.value.set(...k.clear);
}
