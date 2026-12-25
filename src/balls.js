// How balls are drawn (level 5). The top of every pit is a flat sheet (chunkgen.js), and its shader finds, along each
// ray, which of the balls lying there it meets: heap.js `site` says where they lie and what colour they are, here
// again in GLSL. The ones round the body are drawn one by one instead (ballpit.js), each a square with a ball
// traced in it, and the sheet leaves those out (`uNear`).
import * as THREE from 'three';
import { COMMON, DARK, FARFOG, LAMPLIGHT, NFEET } from './materials.js';
import { PX, PZ, PY, RB, TOP } from './heap.js';

// what is in each mix (sRGB; a zone has one, `mix` in worldgen.js): all sorts; blue and white; nothing but red; sugar; white; whatever was left
const SETS = [
  [0xb3231b, 0xd9a313, 0x1c4f9e, 0x2b8a3a, 0xd4591b, 0xb3231b, 0x1c4f9e, 0xd9a313],
  [0x1a4c9c, 0xd9dad6, 0x2f79bd, 0xd9dad6, 0x7fb4d6, 0x1a4c9c, 0xc4d6de, 0x173a78],
  [0xb0201a, 0xa81c18, 0xb8281d, 0x9c1a18, 0xb3231b, 0xad201a, 0xc23022, 0x8e1716],
  [0xdf9fae, 0xa9d3bd, 0xe6d9b0, 0xb9a9d6, 0xe8b78e, 0xdf9fae, 0xa8c6dd, 0xe9e4d6],
  [0xd8d5ca, 0xd0ccc0, 0xdedbd1, 0xc8c4b8, 0xd8d5ca, 0xe0ddd4, 0xccc9be, 0xd3cfc3],
  [0xd9a313, 0xc9861a, 0x8a8f2c, 0xd9a313, 0xb86a1c, 0x3a7a46, 0xe0bd4e, 0x7c4a20],
];
const linear = (c) => [16, 8, 0].map((s) => ((c >> s & 255) / 255) ** 2.2);
export const COLOURS = SETS.map((s) => s.map(linear));
const all = COLOURS.flat().map((c) => new THREE.Vector3(...c));
const mean = COLOURS.map((s) => new THREE.Vector3(...[0, 1, 2].map((k) => s.reduce((a, c) => a + c[k], 0) / 8)));
// the balls that are drawn one by one: x, z, how far out, and the height of their pit
export const uNear = { value: new THREE.Vector4(0, 0, 0, -1e4) };

const f = (v) => v.toFixed(4);
const SHADE = /* glsl */ `
uniform vec3 uFogCol, uFlickCol; uniform float uFogDen, uFlick;
uniform vec4 uPanic, uDark; uniform float uDarkR; uniform vec3 uFeet[${NFEET}];
${COMMON}
${DARK}
${FARFOG}
${LAMPLIGHT}
vec3 lit(vec4 l, vec3 p){
  vec3 light = (l.rgb + uFlickCol * l.a * uFlick) * power(p);
  if (uPanic.x > 0.) light *= mix(1., mix(.22, 1., smoothstep(uPanic.w-.06, uPanic.w+.06, vn(p.xz*.05+uPanic.yz))), uPanic.x);
  if (uDark.w > 0.) light *= dark(p, true);
  return light;
}
// one ball: hollow plastic, blown in two halves, handled by a great many people. shut: how much is packed round it
vec3 plastic(vec3 n, vec3 v, vec3 p, vec3 c, vec3 light, vec3 axis, float shut){
  float up = .5 + .5 * n.y;
  float ao = mix(shut, 1., smoothstep(.12, .95, up));
  vec3 r = reflect(-v, n);
  float gloss = pow(max(r.y, 0.), 20.) * .55 + pow(max(r.y, 0.), 4.) * .06;
  float rim = pow(1. - clamp(dot(n, v), 0., 1.), 4.);
  float seam = smoothstep(.02, .06, abs(dot(n, axis)));
  float grime = .84 + .16 * vn(p.xz * 60. + p.y * 40.);
  vec3 col = light * (c * (.2 + .95 * up) * ao * grime * (.72 + .28 * seam) + (gloss + .12 * rim) * ao);
  vec3 beam = lamp(p, n);
  if (uDark.w > 0.) beam *= dark(p, true);
  return col + beam * (c * mix(shut, 1., .6) * (.72 + .28 * seam) + .35 * pow(max(dot(n, v), 0.), 60.));
}
vec3 far(vec3 col, vec3 light, float dist){
  vec3 haze = uFogCol * (.036 + .65 * min(1.3, dot(light, vec3(.3,.5,.2))));
  col = mix(haze, col, exp(-pow(dist * uFogDen, 2.)));
  return mix(col, uFarCol, farFog(dist));
}
vec3 axisOf(uint h){ return normalize(vec3(float(h & 63u) - 31.5, float((h >> 6) & 63u) - 31.5, float((h >> 12) & 63u) - 31.5)); }
`;

export function ballMaterials(uniforms) {
  const made = [];
  return (mix) => made[mix] || (made[mix] = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uNear, uColours: { value: all.slice(mix * 8, mix * 8 + 8) }, uMean: { value: mean[mix] } },
    vertexShader: /* glsl */ `
      attribute vec4 aLight; varying vec4 vLight; varying vec3 vW;
      void main(){ vLight = aLight; vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: /* glsl */ `
      precision highp float; precision highp int;
      uniform vec4 uNear; uniform vec3 uColours[8], uMean;
      varying vec4 vLight; varying vec3 vW;
      ${SHADE}
      uint hashOf(ivec3 c){
        uint h = (uint(c.x) * 0x27d4eb2du) ^ (uint(c.y) * 0x165667b1u) ^ (uint(c.z) * 0x9e3779b1u);
        h ^= h >> 15; h *= 0x85ebca6bu; h ^= h >> 13; h *= 0xc2b2ae35u; h ^= h >> 16;
        return h;
      }
      // the nearest ball of layer l that the ray from vW along d meets (mine: it is one of those that are drawn by themselves,
      // and may well have been pushed away from there)
      bool meet(vec3 d, int l, float level, out vec3 n, out uint who, out vec3 at, out bool mine){
        float down = ${f(TOP)} + float(l) * ${f(PY)}, t = down * .55 / max(.12, -d.y);
        vec2 q = vW.xz + d.xz * t;
        int j0 = int(floor(q.y / ${f(PZ)} - .4 * float(l & 1)));
        float best = 1e9; mine = false;
        for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) {
          int j = j0 + b;
          int i = int(floor(q.x / ${f(PX)} - .5 * float(j & 1) - .33 * float(l & 1))) + a;
          vec3 c = vec3((float(i) + .5 + .5 * float(j & 1) + .33 * float(l & 1)) * ${f(PX)}, level - down, (float(j) + .5 + .4 * float(l & 1)) * ${f(PZ)});
          // (most of the nine are missed however they lie: those need no hash)
          vec3 w = vW - c;
          float past = dot(w, d);
          if (dot(w, w) - past * past > ${f((RB + 0.0302) ** 2 + 1e-4)}) continue;
          uint h = hashOf(ivec3(i, j, l));
          c += vec3(float(h & 255u) / 255. - .5, float((h >> 16) & 255u) / 255. - .5, float((h >> 8) & 255u) / 255. - .5) * vec3(.034, .036, .034);
          vec3 o = vW - c;
          float m = dot(o, d), k = dot(o, o) - ${f(RB * RB)}, disc = m * m - k;
          if (disc < 0.) continue;
          float s = -m - sqrt(disc);
          if (s < best && s > -.12) { best = s; n = (o + d * s) / ${f(RB)}; who = h; at = vW + d * s; mine = abs(uNear.w - level) < .02 && distance(c.xz, uNear.xy) < uNear.z; }
        }
        return best < 1e8;
      }
      void main(){
        vec3 d = vW - cameraPosition;
        float dist = length(d); d /= dist;
        vec3 light = lit(vLight, vW), v = -d, n, at, col;
        uint who; bool mine = false;
        // Too far to tell one from another, the whole of it is one colour with patches in it.
        float px = dist * .0018, blur = smoothstep(.012, .05, px / max(.1, -d.y * .8 + .2));
        vec3 field = vec3(0.);
        if (blur > 0.) {
          // (soft blots of four of its colours, a few balls wide: squares of them would look like brickwork)
          vec2 q = mat2(.8, .6, -.6, .8) * vW.xz * 6.3;
          vec4 blot = vec4(vn(q), vn(q.yx + 17.3), vn(q * 1.13 + 41.), vn(q.yx * .9 - 23.)); blot *= blot * blot; blot /= dot(blot, vec4(1.)) + .001;
          vec3 four = blot.x * uColours[0] + blot.y * uColours[1] + blot.z * uColours[2] + blot.w * uColours[3];
          vec3 patchy = .82 * mix(uMean, four, .42 * (1. - smoothstep(.02, .1, px)) + .08);
          field = light * patchy * (.62 + .3 * vn(vW.xz * 1.3)) + light * .05 * pow(1. - clamp(-d.y, 0., 1.), 3.) + .8 * lamp(vW, vec3(0., 1., 0.)) * uMean;
        }
        if (blur >= 1.) col = field;
        else {
          float level = vW.y;
          bool any = meet(d, 0, level, n, who, at, mine);
          if (mine) discard;
          if (any) col = plastic(n, v, at, uColours[int(who >> 29)], light, axisOf(who), .22);
          else {
            any = meet(d, 1, level, n, who, at, mine);
            if (mine) discard;
            col = any ? plastic(n, v, at, uColours[int(who >> 29)], light * .3, axisOf(who), .1) : light * uMean * .035;
          }
          col = mix(col, field, blur);
        }
        gl_FragColor = vec4(far(col, light, dist), 1.);
      }`,
  }));
}

// a ball drawn by itself: aBall its middle, aMoved how far it is from where it lay (it has rolled that far), aTint its colour and how much
// is packed round it, aLight; aSeam: the hash its seam comes from.
// They lie in heaps, five or ten of them behind one another in every pixel, and a shader that writes the depth is run for them all.
// So the square stands where its ball is nearest, the shader promises only ever to push that further away
// (EXT_conservative_depth; main.js asks for it), and they are drawn nearest first (ballpit.js): what is hidden costs nothing.
// Raw, since the promise has to come before everything three.js would put in front.
export function oneBall(uniforms) {
  return new THREE.RawShaderMaterial({
    uniforms, glslVersion: THREE.GLSL3,
    vertexShader: /* glsl */ `
      #define attribute in
      #define varying out
      precision highp float;
      uniform mat4 projectionMatrix, viewMatrix; uniform vec3 cameraPosition;
      attribute vec3 position;
      attribute vec3 aBall, aMoved; attribute vec4 aTint, aLight; attribute float aSeam;
      varying vec3 vC, vP, vAxis; varying vec4 vTint, vLight;
      void main(){
        vec3 to = cameraPosition - aBall; float d = max(length(to), ${f(RB * 1.05)}); vec3 z = to / d;
        vec3 x = normalize(cross(vec3(0.,1.,.001), z)), y = cross(z, x);
        float front = max(d - ${f(RB + 0.001)}, min(d, .07)), s = ${f(RB)} * front / sqrt(max(d*d - ${f(RB * RB)}, 1e-5));   // (but never nearer than the lens can see)
        vC = aBall; vTint = aTint; vLight = aLight;
        vP = cameraPosition - z * front + (x * position.x + y * position.y) * s * 1.04;
        vec3 a = normalize(fract(aSeam * vec3(.7548, .5698, .3281) * 97.) - .5), m = aMoved;
        float roll = length(m.xz) / ${f(RB)};
        if (roll > .001) { vec3 k = normalize(vec3(m.z, 0., -m.x)); a = a * cos(roll) + cross(k, a) * sin(roll) + k * dot(k, a) * (1. - cos(roll)); }
        vAxis = a;
        gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.);
      }`,
    fragmentShader: /* glsl */ `
      #ifdef GL_EXT_conservative_depth
      #extension GL_EXT_conservative_depth : enable
      #endif
      #define varying in
      precision highp float; precision highp int;
      #ifdef GL_EXT_conservative_depth
      layout(depth_greater) out highp float gl_FragDepth;
      #endif
      out highp vec4 colour;
      #define gl_FragColor colour
      uniform mat4 projectionMatrix, viewMatrix; uniform vec3 cameraPosition;
      varying vec3 vC, vP, vAxis; varying vec4 vTint, vLight;
      ${SHADE}
      void main(){
        vec3 d = normalize(vP - cameraPosition), o = cameraPosition - vC;
        float m = dot(o, d), disc = m*m - dot(o, o) + ${f(RB * RB)};
        if (disc < 0.) discard;
        float t = -m - sqrt(disc);
        if (t < .02) discard;
        vec3 p = cameraPosition + d * t, n = (p - vC) / ${f(RB)}, light = lit(vLight, p);
        vec4 c = projectionMatrix * viewMatrix * vec4(p, 1.);
        gl_FragDepth = .5 + .5 * c.z / c.w;
        gl_FragColor = vec4(far(plastic(n, -d, p, vTint.rgb, light, vAxis, vTint.a), light, t), 1.);
      }`,
  });
}
