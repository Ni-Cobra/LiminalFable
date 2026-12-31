// How the crafted props are lit (crafted-view.js draws them): one shader for every material there is (finishes.js), which only looks up what each is like.
// The light is the block's baked light where the thing stands, and the camcorder's lamp; the haze, the power, the darkness of the creature are everybody's (materials.js).
import * as THREE from 'three';
import { COMMON, DARK, LAMPLIGHT, NFEET } from './materials.js';
import { HAZE } from './haze.js';
import { FINISHES, NAMES } from './finishes.js';
import { N } from './occlusion.js';

export const SLOTS = [8, 8, 3];   // the volumes of occlusion.js lie side by side in one texture: how many along x, y and z
export const NSLOTS = SLOTS[0] * SLOTS[1] * SLOTS[2];
const NF = NAMES.length, all = NAMES.map((n) => FINISHES[n]), rows = (f) => all.map((q) => new THREE.Vector4(...f(q)));
// (uCraft*: the same for all of them. The textures come later: crafted-view.js)
export const craftUniforms = () => ({
  uGrain: { value: null }, uOcc: { value: null }, uModels: { value: null },
  uFa: { value: rows((q) => [q.layer, 1 / q.size[0], 1 / q.size[1], q.rough]) }, uFb: { value: rows((q) => [q.metal, q.bump, q.tone, q.warm]) },
  uFc: { value: rows((q) => q.worn.slice(0, 4)) }, uFd: { value: rows((q) => [q.worn[4], q.fuzz, q.dust, q.glow || -q.clear]) },
});

const INSTANCE = /* glsl */ `
attribute vec4 iAt, iTurn, iA, iB, iLight, iFrom, iMore;
uniform highp sampler2D uModels;
vec3 turnBy(vec4 q, vec3 p){ vec3 t = 2. * cross(q.xyz, p); return p + q.w * t + cross(q.xyz, t); }
vec3 slotAt(float slot){ return vec3(mod(slot, ${SLOTS[0]}.), mod(floor(slot / ${SLOTS[0]}.), ${SLOTS[1]}.), floor(slot / ${SLOTS[0] * SLOTS[1]}.)); }
`;
const OCC = /* glsl */ `
uniform highp sampler3D uOcc;
vec2 seen(vec3 q, vec3 slot){ return texture(uOcc, (slot + clamp(q, ${(.5 / N).toFixed(5)}, ${(1 - .5 / N).toFixed(5)})) / vec3(${SLOTS.map((v) => v + '.').join(',')})).rg; }
`;

export function makeCraftedMaterial(uniforms, { clear = false } = {}) {
  return new THREE.ShaderMaterial({
    uniforms, transparent: clear, depthWrite: !clear, side: THREE.FrontSide,
    vertexShader: /* glsl */ `
      attribute vec2 aUv; attribute vec4 aPaint, aKind;
      uniform vec4 uFa[${NF}], uFb[${NF}], uFc[${NF}], uFd[${NF}];
      varying vec3 vW, vN, vCol, vQ; varying vec4 vUv, vLight, vFrom;
      flat varying vec4 vFa, vFb, vFc, vFd, vK; flat varying vec3 vSlot;
      ${INSTANCE}
      void main(){
        int f = int(aKind.x + .5), slot = int(iA.w + .5);
        vec4 m = texelFetch(uModels, ivec2(slot, 0), 0), s = texelFetch(uModels, ivec2(slot, 1), 0);
        vec3 p = position.xyz * m.w, n = normal;
        vW = iAt.xyz + turnBy(iTurn, p * iAt.w); vN = turnBy(iTurn, n);
        // (a little way off the surface, or it would be in its own dark)
        vQ = (p - m.xyz) * s.xyz + n * ${(1.05 / N).toFixed(4)};
        vSlot = slotAt(iA.w);
        vFa = uFa[f]; vFb = uFb[f]; vFc = uFc[f]; vFd = uFd[f];
        vCol = pow(aPaint.rgb, vec3(2.2)) * (aKind.y < .5 ? vec3(1.) : aKind.y < 1.5 ? iA.rgb : iB.rgb);
        vec2 uv = aUv / 2048.;
        vUv = vec4(uv * vFa.yz + (vFa.x == 13. ? vec2(0.) : vec2(iB.w * .37, iB.w * .61)), uv * .83 + iB.w * vec2(3.1, 7.7));
        vLight = iLight * max(.25, 1. + dot(iMore.xyz, p));
        vFrom = vec4(iFrom.xyz, aPaint.a); vK = vec4(aKind.z / 127.5 - 1., aKind.w / 255., iB.w, p.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
      }`,
    fragmentShader: /* glsl */ `
      precision highp float; precision highp sampler2DArray;
      uniform vec3 uFlickCol; uniform float uFlick;
      uniform vec4 uDark; uniform float uDarkR; uniform vec3 uFeet[${NFEET}];
      uniform sampler2DArray uGrain;
      varying vec3 vW, vN, vCol, vQ; varying vec4 vUv, vLight, vFrom;
      flat varying vec4 vFa, vFb, vFc, vFd, vK; flat varying vec3 vSlot;
      ${COMMON}
      ${DARK}
      ${HAZE}
      ${LAMPLIGHT}
      ${OCC}
      // What a thing here has round it to mirror: long lamps in rows in a pale ceiling, a wall, a floor half as bright. Rough things see it blurred.
      float room(vec3 R, float rough){
        float up = R.y, soft = .06 + rough * 1.6, blur = .1 + .7 * rough;
        vec2 q = vW.xz + R.xz * (2.1 / max(up, .08)), g = abs(fract(q / vec2(4.2,3.4) + .31) - .5) * vec2(4.2,3.4);
        float lamp = smoothstep(.62 + soft, .62 - soft * .4, g.x) * smoothstep(.17 + soft, .17 - soft * .3, g.y);
        lamp = mix(lamp, .07, smoothstep(.25, .75, rough));
        float env = mix(.17, .44, smoothstep(-blur, blur * .6, up)), sharp = 1. - smoothstep(.1, .5, rough);
        // (doors, corners, what stands about: a wall is not one grey)
        if (sharp > 0.) { float a = atan(R.x, R.z); env *= 1. + sharp * (.9 * vn(vec2(a * 2.4 + 9., 3.)) + .5 * vn(vec2(a * 7. + 40., up * 3.)) - .72) * smoothstep(.75, .3, abs(up)); env *= 1. - .55 * sharp * smoothstep(.1, .02, abs(up + .12)); }
        env = mix(env, .66, smoothstep(.12 - blur * .4, .3 + blur, up));
        return env + lamp * smoothstep(.06, .3 + blur * .4, up) * 4.6;
      }
      void main(){
        vec3 V = cameraPosition - vW; float dist = length(V); V /= max(.001, dist);
        vec3 N = normalize(vN);
        float clear = max(0., -vFd.w), glow = max(0., vFd.w);
        vec4 tx = texture(uGrain, vec3(vUv.xy, vFa.x)), dirt = texture(uGrain, vec3(vUv.zw, 15.));
        // the slope of its surface, along the way its grain lies in space
        vec2 slope = (tx.rg * 2. - 1.004) * vFb.y;
        if (dist < 7.) {
          vec3 px = dFdx(vW), py = dFdy(vW); vec2 ux = dFdx(vUv.zw), uy = dFdy(vUv.zw);
          vec3 a = cross(py, N), b = cross(N, px), T = a * ux.x + b * uy.x, U = a * ux.y + b * uy.y;
          float l = max(dot(T, T), dot(U, U));
          if (l > 0.) N = normalize(N - (T * slope.x + U * slope.y) * inversesqrt(l) * (1. - smoothstep(4., 7., dist)));
        }
        float ndv = clamp(dot(N, V), 0., 1.);
        vec2 occ = seen(vQ, vSlot);
        float open = .16 + .84 * min(1., occ.r * 1.75), over = min(1., occ.g * 1.25);
        // its colour: the tone of the grain, redder where it is darker; then what is rubbed off its edges, what hands left, dust
        float tone = 1. + (tx.b * 2. - 1.) * vFb.z;
        vec3 col = vCol * pow(vec3(max(.02, tone)), vec3(1.) + vFb.w * vec3(-.15, .35, .8));
        float rough = clamp(vFa.w + (tx.a - .502) * .9 - vK.x * .3, .03, 1.), metal = vFb.x;
        float bare = smoothstep(.3, .62, vFrom.w * (.35 + 1.15 * dirt.a) + (vFrom.w - .5) * .35);
        vec3 under = mix(min(vec3(.9), col * 1.35 + .02), pow(vFc.rgb, vec3(2.2)), vFc.a);
        col = mix(col, under, bare * .85); rough = mix(rough, vFd.x, bare * .7);
        float grime = vK.y;
        col *= 1. - grime * (.2 * smoothstep(.3, .85, dirt.b) + .2 * dirt.r * (1. - metal));
        rough = clamp(rough + grime * (.24 * dirt.g - .07) + .25 * dirt.r * grime, .03, 1.);
        float dusty = grime * vFd.z * smoothstep(.45, .98, normalize(vN).y) * over * (.16 + .5 * dirt.b);
        col = mix(col, vec3(.3, .28, .25), dusty * .62); rough = mix(rough, .95, dusty); metal *= 1. - dusty * .8;
        // the light there is
        vec3 light = vLight.rgb + uFlickCol * vLight.a * uFlick;
        float left = power(vW); if (uDark.w > 0.) left *= dark(vW, true);
        light *= left;
        float strength = min(1., length(vFrom.xyz)); vec3 L = vFrom.xyz / max(.01, length(vFrom.xyz));
        float bounce = mix(.36, 1., smoothstep(-1., .9, N.y));
        float ndl = dot(N, L), direct = strength * over * mix(max(0., ndl), .5 * ndl + .5, .25 + .4 * vFd.y);
        vec3 lit = light * (bounce * (.1 + .9 * open) * .86 + direct * .6);
        vec3 beam = lamp(vW, N); if (uDark.w > 0.) beam *= dark(vW, true);
        beam *= .45 + .55 * open;
        // what it throws back: everything mirrors at a slant, metal does straight on, in its own colour
        vec3 f0 = mix(vec3(.04), col, metal); float flat_ = pow(1. - ndv, 5.) * (1. - rough) * (1. - .6 * rough);
        vec3 F = f0 + (1. - f0) * flat_, R = reflect(-V, N);
        vec3 H = normalize(L + V); float a2 = max(.004, rough * rough * rough * rough), nh = max(0., dot(N, H)), d = nh * nh * (a2 - 1.) + 1.;
        float shine = min(6., a2 / (d * d) * .32) * strength * over * max(0., ndl) * (1. - .5 * rough);
        float hidden = mix(open, over, smoothstep(-.2, .6, R.y)); F *= 1. - .8 * rough * rough * (1. - metal);
        vec3 spec = F * light * (room(R, rough) * hidden * (1. - .35 * rough * (1. - metal)) + shine);
        float straight = min(8., .3 * a2 / pow(max(1e-3, ndv * ndv * (a2 - 1.) + 1.), 2.));   // (the lamp is at the lens)
        spec += beam * F * straight;
        vec3 body = col * (1. - metal) * (1. - clear);
        vec3 c = body * (lit + beam) + spec;
        c += col * vFd.y * (.35 * light * open + .5 * beam) * pow(1. - ndv, 3.);   // (the nap of cloth against the light)
        c += col * glow * 3.2 * left;
        ${clear ? `
        // (what is behind it comes through: thicker, and more of its colour, where it is seen at a slant)
        float alpha = .06 + clear * (.28 + .5 * pow(1. - ndv, 1.6)) + max(F.g, .5 * dirt.r * grime) + .1 * dirt.g * grime;
        c = col * (light * open * .8 + beam) * clear + spec + light * .1 * dirt.g * grime * open;
        if (clear > .99) { alpha = min(.9, 1.5 * (vK.x * .5 + .5)); c = (vCol * .55 * (lit + .5 * beam) + light * .03) * alpha; }
        alpha = clamp(alpha, 0., 1.); c /= max(alpha, .02);` : 'float alpha = 1.;'}
        gl_FragColor = vec4(inHaze(c, vW, dist, left), alpha);
      }`,
  });
}

// What stands on a floor takes the light off it: the bottom of the volume, laid on the floor round every thing that is near
export function makeShadowMaterial(uniforms) {
  return new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -3,
    vertexShader: /* glsl */ `
      varying vec3 vW, vQ; flat varying vec3 vSlot; varying float vFade;
      ${INSTANCE}
      void main(){
        int slot = int(iA.w + .5); vec4 m = texelFetch(uModels, ivec2(slot, 0), 0), s = texelFetch(uModels, ivec2(slot, 1), 0);
        vQ = vec3(position.x + .5, ${(1.1 / N).toFixed(4)}, position.z + .5); vSlot = slotAt(iA.w);
        vec3 p = vec3(m.x + vQ.x / s.x, 0., m.z + vQ.z / s.z);
        vW = iAt.xyz + turnBy(iTurn, p * iAt.w) + vec3(0., .004, 0.);
        vFade = 1. - smoothstep(14., 19., distance(cameraPosition, iAt.xyz));
        gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
      }`,
    fragmentShader: /* glsl */ `
      precision highp float; varying vec3 vW, vQ; flat varying vec3 vSlot; varying float vFade;
      ${HAZE}
      ${OCC}
      void main(){
        vec2 occ = seen(vQ, vSlot); vec2 e = min(vQ.xz, 1. - vQ.xz);
        float edge = smoothstep(0., .13, min(e.x, e.y)), dim = 1. - min(1., (.45 * occ.r * 1.72 + .55 * occ.g * 1.12));
        float dist = distance(cameraPosition, vW), a = .74 * dim * (1.4 - .4 * dim) * edge * vFade;
        gl_FragColor = vec4(vec3(0.), a * (1. - haze(vW, dist, 1.).a) * (1. - farFog(dist)));
      }`,
  });
}
