// Small hand-rolled post chain: HDR scene -> bloom (bright pass + separable blur at 1/4 res)
// -> contact shading, camera exposure and shutter -> tape -> display.
// On a phone what a pass costs is mostly what it moves to memory and back: so what holds light is packed into 4 bytes a pixel (`light`), what nobody
// reads again is never written out (`forget`), and the scene is no finer than the pace of the device allows (`setScale`, pace.js).
import * as THREE from 'three';
import { METER, PICKUP, RECORD } from './tape.js';
import { WIDTH as GLASS_W, HEIGHT as GLASS_H } from './lens-water.js';
import { DECK } from './deck-picture.js';
import { KEPT } from './ending.js';
import { ORDER } from './worldgen.js';

const TILE = [192, 144];   // one picture kept
const VS = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// A chase: the operator runs with the camcorder and knocks it about, and it keeps losing lock
// (`breaks`). Times in seconds.
export const BREAK = {
  every: [0.35, 2.2],     // between one fault and the next, with the chase at its height
  tear: [0.15, 0.9],      // a tracking band torn right across: how long
  flag: [0.05, 0.4],      // the whole picture torn sideways in slabs
  shove: [6, 34],         // ... by this many samples (of 768)
  snow: [0.06, 0.35],     // nothing on the tape but snow (the sound cuts out with it)
  mono: [0.2, 1.2],       // the colour gone
};
// The format of everything that holds light (scene, bloom, mirrors): 11, 11 and 10 bits, floating. Finer than the noise of the pickup, and half of what
// half floats would take. Where it cannot be drawn into, half floats it is.
export const light = (renderer) => (renderer.extensions?.has('EXT_color_buffer_float') ? { type: THREE.HalfFloatType, format: THREE.RGBFormat, internalFormat: 'R11F_G11F_B10F' } : { type: THREE.HalfFloatType });
const R = ([a, b]) => a + Math.random() * (b - a);
const sign = () => (Math.random() < 0.5 ? -1 : 1);

export class Post {
  constructor(renderer) {
    this.r = renderer;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.off = new Set();   // passes left out, to find out what each costs (?off=, docs/tools.md)
    this.mark = null;       // told the name of every pass as it begins (stats.js)
    this.scale = 1;
    const hdr = light(renderer), opt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.rtScene = new THREE.WebGLRenderTarget(4, 4, { ...opt, ...hdr, depthBuffer: true, depthTexture: new THREE.DepthTexture(4, 4), samples: 4 });
    this.rtA = new THREE.WebGLRenderTarget(4, 4, { ...opt, ...hdr });
    this.rtB = new THREE.WebGLRenderTarget(4, 4, { ...opt, ...hdr });
    this.rtSmear = new THREE.WebGLRenderTarget(4, 1, { ...opt, ...hdr });   // (one row: how bright each column of the picture is)
    this.bright = new THREE.ShaderMaterial({
      uniforms: { tMap: { value: null }, uPx: { value: new THREE.Vector2() } },
      vertexShader: VS, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */ `
        uniform sampler2D tMap; uniform vec2 uPx; varying vec2 vUv;
        void main(){
          vec3 c = vec3(0.0);
          for (int y = -1; y <= 1; y += 2) for (int x = -1; x <= 1; x += 2) {
            vec3 s = min(texture2D(tMap, vUv + vec2(float(x), float(y)) * uPx).rgb, vec3(12.0));
            float l = max(s.r, max(s.g, s.b));
            c += s * smoothstep(0.85, 1.7, l);
          }
          gl_FragColor = vec4(c * 0.25, 1.0);
        }`,
    });
    this.blur = new THREE.ShaderMaterial({
      uniforms: { tMap: { value: null }, uDir: { value: new THREE.Vector2() } },
      vertexShader: VS, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */ `
        uniform sampler2D tMap; uniform vec2 uDir; varying vec2 vUv;
        void main(){
          vec3 c = texture2D(tMap, vUv).rgb * 0.1964;
          c += (texture2D(tMap, vUv + uDir * 1.411).rgb + texture2D(tMap, vUv - uDir * 1.411).rgb) * 0.2969;
          c += (texture2D(tMap, vUv + uDir * 3.294).rgb + texture2D(tMap, vUv - uDir * 3.294).rgb) * 0.0945;
          c += (texture2D(tMap, vUv + uDir * 5.176).rgb + texture2D(tMap, vUv - uDir * 5.176).rgb) * 0.0104;
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    // A CCD drains a very bright light down its column: a pale streak
    // through the picture, above and below it.
    this.smear = new THREE.ShaderMaterial({
      uniforms: { tMap: { value: this.rtA.texture } },
      vertexShader: VS, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */ `
        uniform sampler2D tMap; varying vec2 vUv;
        void main(){
          vec3 s = vec3(0.);
          for (int i = 0; i < 16; i++) s += max(texture2D(tMap, vec2(vUv.x, (float(i) + .5) / 16.)).rgb - 1.1, 0.);
          gl_FragColor = vec4(s * vec3(.9, .85, 1.) * .016, 1.);
        }`,
    });
    this.rtContact = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, format: THREE.RedFormat });
    this.occlusion = new THREE.ShaderMaterial({
      uniforms: { tDepth: { value: this.rtScene.depthTexture }, uView: { value: new THREE.Vector4() } },
      vertexShader: VS, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform highp sampler2D tDepth;
        uniform vec4 uView;
        vec3 viewPoint(vec2 uv) {
          // The half-size pass often lands exactly between two depth samples.
          // Reconstruct from the actual texel centre, including for the spiral.
          ivec2 size = textureSize(tDepth, 0);
          ivec2 pixel = clamp(ivec2(uv * vec2(size)), ivec2(0), size - 1);
          vec2 centre = (vec2(pixel) + .5) / vec2(size);
          float z = uView.z / (uView.w - texelFetch(tDepth, pixel, 0).x);
          return vec3((centre * 2. - 1.) * uView.xy, -1.) * z;
        }
        // Horizon of nearby geometry, in camera space. Use the nearer neighbour
        // on each axis for the normal so depth breaks don't draw a dark outline.
        float contact(vec2 uv) {
          vec2 px = 1. / vec2(textureSize(tDepth,0));
          uv = clamp((floor(uv / px) + .5) * px, 1.5 * px, 1. - 1.5 * px);
          vec3 P = viewPoint(uv);
          if (P.z < -24.) return 1.;
          vec3 x1 = viewPoint(uv + vec2(px.x,0.)) - P, x2 = P - viewPoint(uv - vec2(px.x,0.));
          vec3 y1 = viewPoint(uv + vec2(0.,px.y)) - P, y2 = P - viewPoint(uv - vec2(0.,px.y));
          vec3 N = normalize(cross(abs(x1.z)<abs(x2.z)?x1:x2, abs(y1.z)<abs(y2.z)?y1:y2));
          float occ = 0.;
          float angle = 6.283 * fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
          vec2 ray = vec2(cos(angle), sin(angle));
          vec2 radius = min(vec2(.18), .29 / (-P.z * uView.xy));
          for (int i = 0; i < 16; i++) {
            float s = (float(i)+1.)/16.;
            vec2 off = ray * (2.*px + radius * s*s);
            vec3 delta = viewPoint(uv + off) - P;
            float d = dot(delta,delta);
            occ += max(0., (dot(N,delta)-.003) * inversesqrt(d+.0001) - .08) * max(0.,1. - d*1.65);
            ray = mat2(-.73737,.67549,-.67549,-.73737)*ray;
          }
          return mix(max(.36, 1.-occ*.143), 1., smoothstep(13.,24.,-P.z));
        }
        void main(){ gl_FragColor = vec4(contact(vUv)); }`,
    });
    this.previous = new THREE.Matrix4();
    this.meter = new THREE.WebGLRenderTarget(2, 1, { ...opt, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.lastMeter = this.meter.clone();
    this.signal = new THREE.WebGLRenderTarget(4, 4, opt);
    this.lastSignal = this.signal.clone();
    this.tape = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    this.measure = new THREE.ShaderMaterial({
      uniforms: {
        tMap: { value: this.rtScene.texture }, tLast: { value: null }, uDt: { value: 0 }, uTime: { value: 0 }, uStir: { value: 0 },
        tDepth: this.occlusion.uniforms.tDepth, uView: this.occlusion.uniforms.uView,
      },
      vertexShader: VS, fragmentShader: METER, depthTest: false, depthWrite: false,
    });
    const glass = new THREE.DataTexture(new Uint8Array(2*GLASS_W*GLASS_H), GLASS_W, GLASS_H, THREE.RGFormat);
    glass.minFilter = glass.magFilter = THREE.LinearFilter;
    this.final = new THREE.ShaderMaterial({
      uniforms: {
        tDepth: this.occlusion.uniforms.tDepth, uView: this.occlusion.uniforms.uView,
        tField: { value: null }, uMemory: { value: 0 },
        tMeter: { value: null }, uSample: { value: new THREE.Vector2() },
        uPrevious: { value: new THREE.Matrix4() }, uShutter: { value: 0 }, uField: { value: 0 },
        tOcclusion: { value: this.rtContact.texture },
        tMap: { value: null }, tBloom: { value: null }, tSmear: { value: this.rtSmear.texture }, uTime: { value: 0 }, uExposure: { value: 1 },
        uNoise: { value: 0.033 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uBloom: { value: 0.6 },
        uWet: { value: 0 }, uWash: { value: 0 }, uUnder: { value: 0 }, uUnderCol: { value: new THREE.Vector3(0.35, 0.8, 0.85) },
        tGlass: { value: glass }, uSheet: { value: 0 }, uDropSeed: { value: 0 }, uMist: { value: 0 },
        uFear: { value: new THREE.Vector2(0, 0) },   // x: being chased, y: how dark the picture goes right now
        uFade: { value: 0 },     // signed transition, negative to black and positive to white
        uMilk: { value: 0 },     // down in the white of the baths' way out: the water there is not green
        tStamp: { value: null }, // the camcorder's clock, written into the picture (osd.js)
      },
      vertexShader: VS, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */ `
        uniform sampler2D tMap, tBloom, tSmear; uniform float uTime; uniform float uExposure;
        uniform vec3 uTint; uniform float uBloom; uniform float uUnder; uniform vec3 uUnderCol; uniform vec2 uFear;
        uniform highp sampler2D tDepth;
        uniform sampler2D tMeter;
        uniform mat4 uPrevious;
        uniform vec4 uView;
        uniform vec2 uSample;
        uniform sampler2D tField;
        uniform float uShutter, uField, uNoise, uMemory;
        ${PICKUP}
        uniform float uFade, uMilk;
        uniform sampler2D tStamp;
        varying vec2 vUv;
        uniform sampler2D tOcclusion;
        float contact(vec2 p) {
          vec2 offset = .72 / vec2(textureSize(tOcclusion, 0));
          float ao = texture2D(tOcclusion,p + offset).r + texture2D(tOcclusion,p - offset).r;
          offset.y = -offset.y;
          return .25 * (ao + texture2D(tOcclusion,p + offset).r + texture2D(tOcclusion,p - offset).r);
        }
        // Reproject with the resolved depth: a door jamb passing the lens
        // smears much more than the far wall. Bound the shutter on fast pans.
        vec3 shutter(vec2 uv, float focus, float water) {
          float z = texture2D(tDepth,uv).r;
          vec4 old = uPrevious * vec4(vec3(uv,z) * 2. - 1., 1.);
          vec2 sweep = (uv - (.5 * old.xy / max(.01, old.w) + .5)) * uShutter;
          float span = length(sweep);
          sweep *= min(1., .032 / max(.0001,span));
          // The opposite field is slightly older. Reconstruct in motion
          // from a staggered exposure instead of weaving two sharp frames.
          float other = mod(floor(gl_FragCoord.y) + uField, 2.);
          uv += sweep * (.13 * other - .045);
          // Out of focus by the difference in inverse distance from where
          // the lens is focused (the meter's autofocus): a cheap wide lens
          // wide open, so a near wall or a far room goes visibly soft
          // while the motor finds them.
          float error = abs((uView.w-z)/uView.z - focus);
          // A bead touching the front element is far inside close focus.
          vec2 aperture = uSample * (.5 + min(9., error * 5.5) + 5.5*water);
          float spin = 6.283 * fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
          vec3 c = vec3(0.);
          for (int i = 0; i < 12; i++) {
            float k = (float(i) + .5) / 12.;
            float a = float(i) * 2.39996 + spin;
            c += texture2D(tMap, uv + sweep * (k - .5) + aperture * sqrt(k) * vec2(cos(a), sin(a))).rgb;
          }
          return c / 12.;
        }
        // The thickness and local slope of the film determine how far
        // the rays bend. This happens before the clock goes on the tape.
        uniform sampler2D tGlass;
        uniform float uWet, uWash, uSheet, uDropSeed, uMist;
        float glassNoise(vec2 p) {
          vec2 f = fract(p);
          f = f*f*(3.-2.*f);
          float id = dot(floor(p),vec2(.06711056,.00583715));
          vec4 n = fract(52.982*fract(id+vec4(0.,.06711056,.00583715,.07294771)));
          return mix(mix(n.x,n.y,f.x),mix(n.z,n.w,f.x),f.y);
        }
        vec4 wetLens(vec2 uv) {
          vec2 px = 1.15 / vec2(textureSize(tGlass,0));
          vec2 glass = texture2D(tGlass,uv).rg;
          float h = glass.r;
          float l = texture2D(tGlass,uv-vec2(px.x,0.)).r;
          float r = texture2D(tGlass,uv+vec2(px.x,0.)).r;
          float b = texture2D(tGlass,uv-vec2(0.,px.y)).r;
          float t = texture2D(tGlass,uv+vec2(0.,px.y)).r;
          vec2 slope = vec2(r-l,t-b)*4.7;
          float wet = smoothstep(.001,.095,.48*h+.13*(l+r+t+b));
          vec2 q = uv*vec2(1.33,1.) + uDropSeed;
          float mist = 0.;
          if (uMist > 0.) {
            // Condensation scatters light, especially at the cold edges.
            // Keep its fine grain fixed on the glass between exposures.
            float cloud = .66*glassNoise(q*4.)+.34*glassNoise(q*17.);
            float dew = glassNoise(q*211.);
            float edge = smoothstep(.16,.65,length((uv-.5)*vec2(1.33,1.)));
            mist = uMist*smoothstep(.2,.94,cloud+.42*edge)*(.36+.64*dew);
            mist *= (1.-.7*smoothstep(.02,.8,glass.g))*(1.-.6*wet);
            slope += mist*.12*(vec2(dew,glassNoise(q.yx*236.))-.5);
          }
          if (uSheet > 0.) {
            // The top clears first. Narrow fingers of water hang on
            // longer, leaving beads and their paths on the glass.
            vec2 p = q + vec2(0.,1.3*(1.-uSheet));
            float edge = 1.53*uSheet-.28+.38*(glassNoise(p*vec2(14.,1.))-.5)
                       + .18*(glassNoise(p*vec2(41.,3.))-.5);
            float film = smoothstep(-.06,.08,edge-uv.y)*sqrt(uSheet);
            vec2 folds = vec2(glassNoise(p*vec2(15.,6.)),glassNoise(p.yx*vec2(8.,13.)));
            slope += film*(folds-.5)*1.58;
            wet = max(wet,film);
          }
          return vec4(slope,wet,mist);
        }
        // Video transfer with a black clamp, highlight knee, then clipping.
        vec3 video(vec3 x) {
          x = max(vec3(0.), (x - .004) * 1.65);
          x = min(x,.58) + .48 * (1. - exp(-max(x-.58,0.) / .48));
          return min(vec3(1.), mix(x * 4.5, 1.099 * pow(x,vec3(.45)) - .099, step(.018,x)));
        }
        void main(){
          vec2 uv = vUv;
          vec4 wet = vec4(0.);
          if (uWet > 0.) {
            wet = wetLens(uv);
            uv += wet.xy*vec2(.034,.045);
          }
          // A fast entry sweeps a turbulent sheet up the front glass
          // before the air clears and the lens is wholly under water.
          if (uWash > 0.) {
            vec2 p = uv + vec2(0.,uWash*1.35);
            vec2 film = sin(p.yx*19.+2.6*sin(p*22.+sin(p.yx*47.)));
            uv += uWash*(.032*film + .008*sin(p*84.+film*4.));
          }
          uv += uUnder * vec2(sin(uv.y * 24.0 + uTime * 2.3), cos(uv.x * 19.0 + uTime * 1.9)) * 0.004;
          vec2 d = uv - 0.5;
          float r2 = dot(d, d);
          vec4 meter = texture2D(tMeter,vec2(.25,.5));
          // (the picture breathes in and out a little as the lens focuses)
          uv += d * (.066*r2 - .034 - .005*meter.a);
          vec3 c = shutter(uv, meter.a, wet.z+wet.w*1.6);
          if (uFear.x > .01) {
            vec2 off = d * r2 * .03 * uFear.x;
            c.rb = mix(c.rb, vec2(texture2D(tMap,uv-off).r, texture2D(tMap,uv+off).b), .7);
          }
          vec3 b = texture2D(tBloom, uv).rgb;
          c *= contact(uv);
          c += b * uBloom + texture2D(tSmear, vec2(uv.x, .5)).rgb;
          if (wet.w > 0.) {
            vec3 haze = .5*(texture2D(tBloom,uv*.86+.07).rgb+b);
            c = mix(c,c*.68+vec3(.043,.051,.054)+haze*.7,wet.w);
          }
          if (wet.z > 0.) {
            // A soft reflection of the room in each curved rim.
            vec2 n = wet.xy;
            vec2 ray = clamp(vUv - n*vec2(.34,.45),.002,.998);
            vec3 light = texture2D(tMap,ray).rgb + texture2D(tBloom,ray).rgb;
            float rim = min(1.,dot(n,n));
            float glint = pow(max(0.,dot(normalize(vec3(n,.6)),vec3(.3,-.74,.6))),12.);
            c *= 1.-.2*rim;
            c += wet.z * ((.04+.22*rim)*light + (.066+.26*light)*glint);
          }
          // (under water everything goes green, but a light too bright to look at stays white)
          float hot = smoothstep(1.5, 4.0, max(c.r, max(c.g, c.b)));
          c = mix(c, c * uUnderCol * 1.2 + uUnderCol * 0.03, uUnder * (1.0 - uMilk) * (1.0 - hot));
          c *= 1.0 - smoothstep(0.18, 0.95 - 0.15 * uFear.x, r2 * 1.5) * (0.55 + 0.15 * uFear.x);
          // Optical falloff changes how many photons arrive. Electronic
          // gain in a dim room also amplifies the pickup's read noise.
          c = pickup(c * uExposure) * uTint * exp2(vec3(meter.r,0.,meter.g) + meter.b);
          // running for your life, the picture goes in and out: dark from the edges in, in waves
          c *= 1.0 - uFear.y * mix(0.45, 1.0, smoothstep(0.0, 0.42, r2 * 1.6));
          c = video(c);
          // The camera fader acts on the video signal. Even at full
          // white the clock and the tape's line noise still come through.
          c = mix(c, vec3(.96,.96,.945)*step(0.,uFade), abs(uFade));
          // The camcorder writes its clock into the picture before it goes to tape.
          vec2 stamp = texture2D(tStamp, vUv).rg;
          c = mix(c, vec3(.03), stamp.g * .8);
          c = mix(c, vec3(.93, .91, .82), stamp.r);
          float y = dot(c,vec3(.299,.587,.114));
          vec2 chroma = (c.br-y) * vec2(.564334,.713267) * mix(.48,1.,smoothstep(.0,.21,y));
          // Reuse a little of the preceding readout in static regions.
          // Reject moving edges so fast pans do not leave a double image.
          vec3 signal = vec3(y,chroma);
          vec3 old = texture2D(tField,vUv).xyz;
          vec3 delta = abs(signal-old);
          float same = 1. - smoothstep(.018,.064,delta.x + delta.y + delta.z);
          vec3 retain = vec3(.54,.89,.89) * (same*uMemory);
          gl_FragColor = vec4(mix(signal,old,retain),1.);
        }`,
    });
    this.record = new THREE.ShaderMaterial({
      uniforms: {
        tSignal: { value: this.signal.texture }, uField: this.final.uniforms.uField,
        uTrack: { value: new THREE.Vector3(.5, 0, 20) }, uJump: { value: 0 },
        uWear: { value: 0 }, uBreak: { value: new THREE.Vector3() },
      },
      vertexShader: VS, fragmentShader: RECORD, depthTest: false, depthWrite: false,
    });
    // The deck that plays the tape back lays its own words over it (osd.js).
    this.display = new THREE.ShaderMaterial({
      uniforms: { tMap: { value: this.tape.texture }, tOsd: { value: null }, uUnsteady: { value: new THREE.Vector2() } },
      vertexShader: VS, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D tMap, tOsd;
        uniform vec2 uUnsteady;   // (where a tape has ended the deck's words do not stand quite still: x how much, y when)
        void main() {
          vec3 rgb = texture2D(tMap,vUv).rgb;
          vec2 at = vUv;
          if (uUnsteady.x > 0.) {
            float row = floor(vUv.y * 576. / 3.), r = fract(sin(dot(vec2(row, floor(uUnsteady.y * 22.)), vec2(12.9898, 78.233))) * 43758.5453);
            at.x += uUnsteady.x * ((r - .5) * .0016 + .0022 * step(.985, r) + .0006 * sin(vUv.y * 31. + uUnsteady.y * 9.));
            at.y += uUnsteady.x * .0012 * sin(uUnsteady.y * 7.3) * step(.6, sin(uUnsteady.y * 1.9));
          }
          vec3 osd = texture2D(tOsd, at).rgb;
          rgb = mix(rgb, vec3(.01), osd.b);
          rgb = mix(rgb, vec3(.01), osd.g * .75);
          rgb = mix(rgb, vec3(.9, .94, .96), osd.r);
          gl_FragColor = vec4(rgb, 1.);
        }`,
    });
    // where a tape has ended, what the deck makes of it (`deck`), and the small pictures of it that were kept (`keep`)
    this.atlas = new THREE.WebGLRenderTarget(KEPT.per * TILE[0], ORDER.length * TILE[1], { depthBuffer: false });
    this.ended = new THREE.ShaderMaterial({
      uniforms: {
        tLast: { value: null }, tKept: { value: this.atlas.texture }, uTile: { value: new THREE.Vector4() }, uT: { value: 0 },
        uLast: { value: 0 }, uKept: { value: 0 }, uBlue: { value: 0 }, uRoll: { value: 0 }, uSnow: { value: 0 }, uGone: { value: 0 }, uBars: { value: 0 },
      },
      vertexShader: VS, fragmentShader: DECK, depthTest: false, depthWrite: false,
    });
    this.copy = new THREE.ShaderMaterial({
      uniforms: { tMap: { value: this.tape.texture } }, vertexShader: VS, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */ `uniform sampler2D tMap; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tMap, vUv); }`,
    });
    this.paused = false; this.slip = 0;   // slip: the tracking slip's strength, for the sound
    this.glitch = { next: 20 + Math.random()*40, t: 0, length: 0, from: 0, to: 0, height: 20, peak: 0, jump: 0 };
    // fear: how hard the chase is, from main.js (0 when there is none); lost: how much of the
    // picture is snow right now, for the sound (recording.js cuts out with it)
    this.fear = 0; this.lost = 0;
    this.stir = 0;   // how much the case is being handled, from main.js: the autofocus loses its mark (opening.js)
    const fault = () => ({ t: 0, length: 1, peak: 0 });
    this.broken = { next: 0, flag: fault(), snow: fault(), mono: fault() };
  }
  // a new shot: no history to blur or meter from, and no chase's fault carried into it
  cut() {
    this.lastTime = null;
    for (const k of ['flag', 'snow', 'mono']) this.broken[k].t = 0;
    this.lost = 0;
  }
  // The tape's own faults, from the CPU: now and then the tracking slips and
  // a band of torn lines drifts through the picture for a second or two, and
  // a field jumps a line. (Paused, `still`; a bar of noise stands in that picture too.)
  faults(dt) {
    const g = this.glitch, u = this.record.uniforms;
    g.next -= dt;
    if (g.next <= 0 && g.t <= 0) this.track(.4 + Math.random()*2.2, 6 + Math.random()*30, .35 + Math.random()*.65);
    let centre = .5, strength = 0, height = 20;
    if (g.t > 0) {
      g.t -= dt;
      const k = 1 - g.t/g.length;
      centre = g.from + (g.to - g.from)*k; height = g.height;
      strength = g.peak * Math.sin(Math.PI*Math.min(1, k)) ** .5;
    }
    this.slip = Math.min(1, strength);
    const jump = this.breaks(dt);
    if (this.paused) { centre = .72; strength = .85; height = 9; }
    u.uTrack.value.set(centre, strength, height);
    g.jump = jump || (Math.random() < dt*(.25 + 3*this.fear) ? sign() * (1 + Math.floor(Math.random()*(1 + 3*this.fear))) : 0);
    u.uJump.value = g.jump;
  }
  // The tracking slips: a band `height` lines tall drifting through the picture for `length` s.
  track(length, height, peak) {
    const g = this.glitch;
    g.length = g.t = length;
    g.from = Math.random(); g.to = Math.min(1, Math.max(0, g.from + (Math.random() - .5)*.8));
    g.height = height; g.peak = peak;
    g.next = 12 + Math.random()*50;
  }
  // A chase (`fear`): run with and knocked about, the camcorder keeps losing lock, a new fault
  // every second or so (`BREAK`): a band torn right across, the whole picture flagging sideways in
  // slabs, the colour gone, or for a moment nothing but snow; and between them the tape is worse
  // all through (`uWear`). Returns a line jump, when one comes with the fault.
  breaks(dt) {
    const b = this.broken, f = this.fear, u = this.record.uniforms;
    let jump = 0;
    if (f > .05) {
      b.next -= dt;
      if (b.next <= 0) { jump = this.strike(f); b.next = R(BREAK.every) / f; }
    } else b.next = R([.4, 1.4]);   // (the first comes soon after it starts)
    const run = (e) => { if (e.t <= 0) return 0; e.t -= dt; return e.t > 0 ? 1 - e.t / e.length : 0; };
    const kf = run(b.flag), ks = run(b.snow), km = run(b.mono);
    const flag = kf > 0 ? b.flag.peak * (.55 + .45 * Math.random()) : 0;
    const snow = ks > 0 ? b.snow.peak * (.75 + .25 * Math.random()) : 0;
    this.lost = snow;
    if (this.paused) u.uBreak.value.set(0, 0, 0);
    else u.uBreak.value.set(flag, snow, km > 0 ? 1 : 0);
    u.uWear.value += (f - u.uWear.value) * Math.min(1, dt * 3);
    return jump;
  }
  strike(f) {
    const b = this.broken, r = Math.random(), k = .5 + .5 * f;
    const start = (e, span, peak) => { e.length = e.t = R(span); e.peak = peak; };
    if (r < .38) this.track(R(BREAK.tear), 12 + Math.random() * 100, (.8 + Math.random() * .7) * k);
    else if (r < .64) start(b.flag, BREAK.flag, sign() * R(BREAK.shove) * k);
    else if (r < .84) {   // (the colour comes back after the picture does)
      start(b.snow, BREAK.snow, .55 + .45 * Math.random());
      start(b.mono, BREAK.mono, 1); b.mono.length = b.mono.t += b.snow.t;
    }
    else {   // everything at once
      start(b.snow, [.08, .25], 1);
      start(b.flag, [.1, .4], sign() * R(BREAK.shove));
      this.track(R(BREAK.tear), 40 + Math.random() * 80, 1.4);
      start(b.mono, BREAK.mono, 1);
    }
    if (Math.random() < .12 && b.mono.t <= 0) start(b.mono, BREAK.mono, 1);
    return Math.random() < .5 ? sign() * Math.round(R([2, 8])) : 0;
  }
  // w, h: the size of the screen the tape is played on (pixels)
  setSize(w, h) { this.full = [w, h]; this.resize(); }
  // how fine the scene is, of that. The tape after it always has its 576 lines, and nothing is cut
  setScale(k) { if (k !== this.scale) { this.scale = k; if (this.full) this.resize(); } }
  resize() {
    let [w, h] = this.full;
    // The tape has a fixed bandwidth even on a high-DPI screen.
    // (4:3 but for the rounding: then it stays what it is, and so does a picture that stands still while the window changes)
    const exact = Math.round(576 * w / Math.max(1, h)), width = Math.abs(exact - 768) < 9 ? 768 : Math.max(2, Math.min(2560, exact));
    if (width !== this.signal.width || this.signal.height !== 576) this.cut();
    this.signal.setSize(width, 576);
    this.lastSignal.setSize(width, 576);
    this.tape.setSize(width, 576);
    this.final.uniforms.uSample.value.set(1 / width, 1 / 576);
    w = Math.max(4, Math.round(w * this.scale)); h = Math.max(4, Math.round(h * this.scale));
    this.rtScene.setSize(w, h);
    this.rtContact.setSize(Math.ceil(w/2), Math.ceil(h/2));
    const bw = Math.max(2, w >> 2), bh = Math.max(2, h >> 2);
    this.rtA.setSize(bw, bh); this.rtB.setSize(bw, bh); this.rtSmear.setSize(bw, 1);
    this.bright.uniforms.uPx.value.set(1 / w, 1 / h);
    this.bw = bw; this.bh = bh;
  }
  // Paused: the last picture there was, once more (dt: real seconds). It is read by heads that stand on one track and do not quite follow it: a bar of
  // noise that wavers, a line up or down now and then, and in the first moment, as the drum finds it, the picture hanging over to one side. All of that is the
  // deck's; what was wrong with the footage at that moment (`glitch`, `broken`) waits with it.
  still(dt) {
    const u = this.record.uniforms, s = (this.stands ||= { t: 0, n: -1, jump: 0, of: null });
    if (s.of !== this.lastTime) { s.of = this.lastTime; s.t = 0; s.n = -1; }
    s.t += dt;
    const n = Math.floor(s.t * 50), sway = Math.sin(s.t * 1.7) + .6 * Math.sin(s.t * 4.3 + 1);
    if (n !== s.n) { s.n = n; s.jump = Math.random() < .07 ? sign() : 0; }
    u.uField.value = Math.floor((this.lastTime || 0) * 50) + n;
    u.uTrack.value.set(.72 + .004 * sway, .85 + .08 * sway, 9 + sway); u.uJump.value = s.jump; u.uBreak.value.set(12 * Math.exp(-s.t * 11), 0, 0);
    u.tSignal.value = this.lastSignal.texture;
    this.mark?.('tape'); this.pass(this.record, this.tape);
    this.mark?.('deck'); this.display.uniforms.tMap.value = this.tape.texture; this.pass(this.display, null);
    this.mark?.(null);
  }
  // the picture there is now, small, into place `slot` of those kept
  keep(slot) {
    const a = this.atlas, x = (slot % KEPT.per) * TILE[0], y = Math.floor(slot / KEPT.per) * TILE[1];
    a.viewport.set(x, y, ...TILE); a.scissor.set(x, y, ...TILE); a.scissorTest = true;
    this.pass(this.copy, a);
  }
  // Where a tape has ended (ending.js `picture`): no scene, no camcorder; the last picture it recorded, or what was kept of it, or nothing, as the deck
  // plays it. t: seconds since it ended
  deck(p) {
    const u = this.ended.uniforms;
    u.tLast.value = this.lastSignal.texture; u.uT.value = p.t; u.uLast.value = p.last; u.uBlue.value = p.blue; u.uRoll.value = p.roll; u.uSnow.value = p.snow; u.uGone.value = p.gone; u.uBars.value = p.bars;
    u.uKept.value = p.tile === null ? 0 : 1;
    if (p.tile !== null) u.uTile.value.set((p.tile % KEPT.per) / KEPT.per, Math.floor(p.tile / KEPT.per) / ORDER.length, 1 / KEPT.per, 1 / ORDER.length);
    this.pass(this.ended, this.signal);
    const r = this.record.uniforms;
    this.final.uniforms.uField.value = Math.floor(p.t * 50);
    r.tSignal.value = this.signal.texture; r.uTrack.value.set(...p.track); r.uWear.value = .25; r.uBreak.value.set(p.tear, 0, 0);
    r.uJump.value = Math.random() < .04 ? sign() : 0;
    this.pass(this.record, this.tape);
    this.display.uniforms.tMap.value = this.tape.texture; this.display.uniforms.uUnsteady.value.set(1, p.t);
    this.pass(this.display, null);
    this.slip = this.lost = 0; this.lastTime = null;
  }
  // What a target had besides what is wanted of it (its depth, or its samples once they are one) need not go to memory
  forget(target) {
    const { r } = this, gl = r.getContext?.(), p = r.properties?.get(target);
    if (!gl?.invalidateFramebuffer || !p?.__webglFramebuffer) return;
    const many = p.__webglMultisampledFramebuffer;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, many || p.__webglFramebuffer);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, many ? [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT] : [gl.DEPTH_ATTACHMENT]);
    r.setRenderTarget(null);
    r.state.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
  }
  pass(mat, target) {
    this.quad.material = mat;
    this.r.setRenderTarget(target);
    this.r.render(this.scene, this.cam);
  }
  render(scene, camera, time, preview = null) {
    const r = this.r, { off } = this, mark = (name) => this.mark?.(name);
    mark('mirror');
    this.reflection?.render(r, scene, camera, this.rtScene.width, this.rtScene.height, off.has('mirror'));
    mark('scene');
    r.setRenderTarget(this.rtScene);
    if (off.has('scene')) r.clear(); else r.render(scene, camera);
    this.forget(this.rtScene);
    if (preview) {
      this.slip = this.lost = 0;
      this.pass(preview, null);
      return;
    }
    mark('bloom');
    this.bright.uniforms.tMap.value = this.rtScene.texture;
    this.pass(this.bright, this.rtA);
    for (let i = 0; i < 2 && !off.has('bloom'); i++) {
      const s = 1 + i * 1.6;
      this.blur.uniforms.tMap.value = this.rtA.texture; this.blur.uniforms.uDir.value.set(s / this.bw, 0);
      this.pass(this.blur, this.rtB);
      this.blur.uniforms.tMap.value = this.rtB.texture; this.blur.uniforms.uDir.value.set(0, s / this.bh);
      this.pass(this.blur, this.rtA);
    }
    this.pass(this.smear, this.rtSmear);
    const u = this.final.uniforms;
    if (u.uWet.value > 0.) {
      const texture = u.tGlass.value;
      this.glass.paint(texture.image.data);
      texture.needsUpdate = true;
      u.uSheet.value = this.glass.sheet;
      u.uMist.value = this.glass.mist;
      u.uDropSeed.value = this.glass.seed;
    }
    const a = camera.projectionMatrix.elements;
    this.occlusion.uniforms.uView.value.set(1/a[0], 1/a[5], camera.near * camera.far / (camera.far-camera.near), camera.far / (camera.far-camera.near));
    mark('contact');
    if (!off.has('contact')) this.pass(this.occlusion, this.rtContact);
    else if (!off.has('.contact')) { off.add('.contact'); const was = r.getClearColor(new THREE.Color()); r.setRenderTarget(this.rtContact); r.setClearColor(0xffffff, 1); r.clear(); r.setClearColor(was, 1); }
    u.tMap.value = this.rtScene.texture; u.tBloom.value = this.rtA.texture; u.uTime.value = time;
    const dt = this.lastTime == null ? 0 : time - this.lastTime;
    this.lastTime = time;
    const m = this.measure.uniforms;
    m.tLast.value = dt ? this.lastMeter.texture : null; m.uDt.value = dt; m.uTime.value = time; m.uStir.value = this.stir;
    mark('meter');
    this.pass(this.measure, this.meter);
    u.tMeter.value = this.meter.texture;
    [this.meter, this.lastMeter] = [this.lastMeter, this.meter];
    u.uPrevious.value.copy(this.previous).multiply(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
    this.previous.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    u.uShutter.value = dt > 0 ? .013 / dt : 0;
    u.uField.value = Math.floor(time * 50);
    u.tField.value = dt > 0 ? this.lastSignal.texture : null;
    u.uMemory.value = dt > 0 ? Math.exp(-dt*30) : 0;
    mark('camera');
    this.pass(this.final, this.signal);
    this.record.uniforms.tSignal.value = this.signal.texture;
    this.faults(Math.max(0, dt));
    [this.signal, this.lastSignal] = [this.lastSignal, this.signal];
    mark('tape');
    if (!off.has('tape')) this.pass(this.record, this.tape);
    mark('deck');
    this.display.uniforms.tMap.value = off.has('tape') ? this.lastSignal.texture : this.tape.texture; this.display.uniforms.uUnsteady.value.set(0, 0);
    this.pass(this.display, null);
    mark(null);
  }
}
