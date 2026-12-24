// Water going over an edge (the baths): thin sheets that leave a sill, or a slot in the wall, at walking pace and
// fall as anything does, tearing into strands on the way, and the white patch each of them beats into the pool
// under it. The generator says where (`falls`, sections.js), the mesher which stretches of that there are and how
// they are lit (chunkgen.js), and this draws them. They stop nobody: you go through them.
import * as THREE from 'three';
import { COMMON, DARK, FARFOG, LAMPLIGHT, NFEET, CIRCUIT } from './materials.js';

// one sheet, as the mesher sends it: x, z (m, the end of its sill), ax (1: it runs along x), width, the way out
// (nx, nz), the heights it begins and ends at, spout (1: out of a slot), light (r, g, b)
export const FALL_FLOATS = 12;
const G = 9.81, OUT = .62, SPOUT = 1.15;   // how fast it leaves (m/s)
export const fallTime = (h) => Math.sqrt(2 * Math.max(0, h) / G);
// how far out from the wall it lands
export const landing = (f, i) => .03 + (f[i + 8] ? SPOUT : OUT) * fallTime(f[i + 6] - f[i + 7]);

export function fallGeometry(f) {
  const pos = [], flow = [], light = [], idx = [];
  let n = 0;
  const vert = (x, y, z, a, b, c, d, i) => { pos.push(x, y, z); flow.push(a, b, c, d); light.push(f[i + 9], f[i + 10], f[i + 11]); return n++; };
  const grid = (U, V, at, i) => {
    const b = n;
    for (let v = 0; v <= V; v++) for (let u = 0; u <= U; u++) vert(...at(u / U, v / V), i);
    for (let v = 0; v < V; v++) for (let u = 0; u < U; u++) { const k = b + u + v * (U + 1); idx.push(k, k + 1, k + U + 2, k, k + U + 2, k + U + 1); }
  };
  for (let i = 0; i < f.length; i += FALL_FLOATS) {
    const [x, z, ax, w, nx, nz, y, to, spout] = f.slice(i, i + 9), h = y - to, T = fallTime(h), v0 = spout ? SPOUT : OUT, reach = landing(f, i);
    const at = (u, out, up) => [x + (ax ? u : 0) + nx * out, up, z + (ax ? 0 : u) + nz * out];
    // the sheet: across, and down in equal steps of time. It narrows a little as it falls faster
    grid(Math.max(2, Math.ceil(w * 2)), Math.max(4, Math.ceil(T * 14)), (u, s) => {
      const t = T * s, pinch = .5 + (u - .5) * (1 - .05 * Math.min(1, t) - (spout ? .05 : 0));
      return [...at(pinch * w, .03 + v0 * t, y - .5 * G * t * t), u * w, t, w, T];
    }, i);
    // where it lands (flow.w < 0: how hard, and which way out from the wall)
    const r = .55 + .2 * T;
    grid(4, 4, (u, s) => [...at(-.35 + u * (w + .7), Math.max(.02, reach - r + 2 * r * s), to + .012), u * (w + .7) - .35, (s * 2 - 1) * r, w, -T], i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 4));
  g.setAttribute('aLight', new THREE.Float32BufferAttribute(light, 3));
  g.setIndex(idx);
  return g;
}

export function fallMaterial(water) {   // (the uniforms of the water: fog, lamp, the time)
  const { uFogCol, uFogDen, uTime, uWaterTint, uDark, uDarkR, uFeet, uFarCol, uFar, uLamp, uLampDir } = water;
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
    uniforms: { uFogCol, uFogDen, uTime, uWaterTint, uDark, uDarkR, uFeet, uFarCol, uFar, uLamp, uLampDir, ...CIRCUIT },
    vertexShader: /* glsl */ `
      attribute vec4 aFlow; attribute vec3 aLight;
      varying vec4 vF; varying vec3 vLight, vW, vV;
      void main(){
        vF = aFlow; vLight = aLight; vW = position; vV = cameraPosition - position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uFogCol, uWaterTint; uniform float uFogDen, uTime;
      uniform vec4 uDark; uniform float uDarkR; uniform vec3 uFeet[${NFEET}];
      varying vec4 vF; varying vec3 vLight, vW, vV;
      ${COMMON}
      ${DARK}
      ${FARFOG}
      ${LAMPLIGHT}
      void main(){
        float dist = length(vV);
        vec3 lit = vLight * power(vW) + .5 * lamp(vW, vV / max(dist, .001));
        if (uDark.w > 0.) lit *= dark(vW, true);
        vec3 col; float alpha;
        float seed = dot(floor(vW.xz * .25), vec2(3.7, 9.1));
        if (vF.w > 0.) {
          // It carries its pattern down with it: whatever left the sill at the same moment is still together,
          // drawn out longer the faster it falls.
          float t = vF.y, born = t - uTime, x = vF.x + seed;
          float sway = .05 * sin(born * 2.3 + x * 1.7) * t;
          float broad = vn(vec2((x + sway) * 3.1, born * 2.6)), mid = vn(vec2((x + sway) * 11., born * 5.3)), fine = vn(vec2((x + sway) * 46., born * 9.));
          float torn = smoothstep(.12, .95, t);
          float body = .46 * broad + .34 * mid + .2 * fine;
          // glass at the sill, strands and gaps further down
          float film = mix(.34, .1, torn) + .16 * mid;
          float strand = smoothstep(.40 + .1 * torn, .60 + .12 * torn, body);
          alpha = mix(film, .86, strand * mix(.55, 1., torn));
          alpha *= mix(1., smoothstep(.3, .46, body + .12 * (1. - torn)), torn);
          float side = min(vF.x, vF.z - vF.x);
          alpha *= smoothstep(-.01, .05 + .1 * torn * broad, side);
          float glint = pow(max(0., vn(vec2((x + sway) * 23., born * 14.)) - .55) * 2.2, 2.);
          col = mix(uWaterTint * lit * .75, lit * vec3(.76, .95, 1.), .3 + .7 * strand) * (.62 + .5 * fine) + lit * glint * .8;
        } else {
          // the pool under it: foam that boils up in a strip and is carried off and bursts
          vec2 p = vF.xy; float r = .55 - .2 * vF.w;
          float out_ = abs(p.y) / r, end = max(0., max(-p.x, p.x - vF.z)) / .35;
          float d = length(vec2(out_, end));
          vec2 q = vW.xz + .05 * sin(vW.zx * 7. + uTime * 3.);
          float drift = uTime * .5;
          float lace = abs(2. * vn(vec2(q.x * 7. + drift, q.y * 7. - drift)) - 1.);
          float boil = vn(q * 19. + vec2(uTime * 2.1, -uTime * 1.7)) * .6 + vn(q * 47. - uTime * 3.) * .4;
          float white = (1. - smoothstep(.1, 1., d)) * (.35 + .75 * boil) + .3 * (1. - lace) * (1. - smoothstep(.5, 1., d));
          alpha = .92 * smoothstep(.22, .7, white);
          col = lit * vec3(.74, .94, 1.) * (.5 + .6 * boil);
        }
        float lum = dot(lit, vec3(.3, .5, .2)), f = 1. - exp(-pow(dist * uFogDen, 2.));
        col = mix(col, uFogCol * (.04 + min(lum, 1.3) * .75), f);
        col = mix(col, uFarCol, farFog(dist));
        gl_FragColor = vec4(col, alpha * smoothstep(.05, .3, dist));
      }`,
  });
}
