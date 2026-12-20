// Small hand-rolled post chain: HDR scene -> bloom (bright pass + separable blur at 1/4 res)
// -> contact shading, camera exposure and shutter -> tape -> display.
import * as THREE from 'three';
import { METER, PICKUP, RECORD } from './tape.js';

const VS = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export class Post {
  constructor(renderer) {
    this.r = renderer;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    const opt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    this.rtScene = new THREE.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: true, depthTexture: new THREE.DepthTexture(4, 4), samples: 4 });
    this.rtA = new THREE.WebGLRenderTarget(4, 4, opt);
    this.rtB = new THREE.WebGLRenderTarget(4, 4, opt);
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
        tMap: { value: this.rtScene.texture }, tLast: { value: null }, uDt: { value: 0 }, uTime: { value: 0 },
        tDepth: this.occlusion.uniforms.tDepth, uView: this.occlusion.uniforms.uView,
      },
      vertexShader: VS, fragmentShader: METER, depthTest: false, depthWrite: false,
    });
    this.final = new THREE.ShaderMaterial({
      uniforms: {
        tDepth: this.occlusion.uniforms.tDepth, uView: this.occlusion.uniforms.uView,
        tField: { value: null }, uMemory: { value: 0 },
        tMeter: { value: null }, uSample: { value: new THREE.Vector2() },
        uPrevious: { value: new THREE.Matrix4() }, uShutter: { value: 0 }, uField: { value: 0 },
        tOcclusion: { value: this.rtContact.texture },
        tMap: { value: null }, tBloom: { value: null }, uTime: { value: 0 }, uExposure: { value: 1 },
        uNoise: { value: 0.033 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uBloom: { value: 0.6 },
        uUnder: { value: 0 }, uUnderCol: { value: new THREE.Vector3(0.35, 0.8, 0.85) },
        uFear: { value: new THREE.Vector3(0, 0, 0) },   // x: being chased, y: the pulse, z: how dark the picture goes right now
        uBreath: { value: 0 },   // out of breath under water: how dark the picture goes right now (1 and over: black)
        uMilk: { value: 0 },     // down in the white of the baths' way out: the water there is not green
        tStamp: { value: null }, // the camcorder's clock, written into the picture (osd.js)
      },
      vertexShader: VS, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */ `
        uniform sampler2D tMap; uniform sampler2D tBloom; uniform float uTime; uniform float uExposure;
        uniform vec3 uTint; uniform float uBloom; uniform float uUnder; uniform vec3 uUnderCol; uniform vec3 uFear;
        uniform highp sampler2D tDepth;
        uniform sampler2D tMeter;
        uniform mat4 uPrevious;
        uniform vec4 uView;
        uniform vec2 uSample;
        uniform sampler2D tField;
        uniform float uShutter, uField, uNoise, uMemory;
        ${PICKUP}
        uniform float uBreath; uniform float uMilk;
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
        vec3 shutter(vec2 uv, float focus) {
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
          vec2 aperture = uSample * (.5 + min(9., error * 5.5));
          float spin = 6.283 * fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
          vec3 c = vec3(0.);
          for (int i = 0; i < 12; i++) {
            float k = (float(i) + .5) / 12.;
            float a = float(i) * 2.39996 + spin;
            c += texture2D(tMap, uv + sweep * (k - .5) + aperture * sqrt(k) * vec2(cos(a), sin(a))).rgb;
          }
          return c / 12.;
        }
        // A CCD drains a very bright light down its column: a pale streak
        // through the picture, above and below it.
        vec3 smear(vec2 uv) {
          vec3 s = vec3(0.);
          for (int i = 0; i < 16; i++) s += max(texture2D(tBloom, vec2(uv.x, (float(i) + .5) / 16.)).rgb - 1.1, 0.);
          return s * vec3(.9, .85, 1.) * .016;
        }
        // Video transfer with a black clamp, highlight knee, then clipping.
        vec3 video(vec3 x) {
          x = max(vec3(0.), (x - .004) * 1.65);
          x = min(x,.58) + .48 * (1. - exp(-max(x-.58,0.) / .48));
          return min(vec3(1.), mix(x * 4.5, 1.099 * pow(x,vec3(.45)) - .099, step(.018,x)));
        }
        void main(){
          vec2 uv = vUv;
          uv += uUnder * vec2(sin(uv.y * 24.0 + uTime * 2.3), cos(uv.x * 19.0 + uTime * 1.9)) * 0.004;
          vec2 d = uv - 0.5;
          float r2 = dot(d, d);
          vec4 meter = texture2D(tMeter,vec2(.25,.5));
          // (the picture breathes in and out a little as the lens focuses)
          uv += d * (.066*r2 - .034 - .005*meter.a);
          vec3 c = shutter(uv, meter.a);
          if (uFear.x > .01) {
            vec2 off = d * r2 * (.03 * uFear.x + .02 * uFear.y);
            c.rb = mix(c.rb, vec2(texture2D(tMap,uv-off).r, texture2D(tMap,uv+off).b), .7);
          }
          vec3 b = texture2D(tBloom, uv).rgb;
          c *= contact(uv);
          c += b * uBloom + smear(uv);
          // (under water everything goes green, but a light too bright to look at stays white)
          float hot = smoothstep(1.5, 4.0, max(c.r, max(c.g, c.b)));
          c = mix(c, c * uUnderCol * 1.2 + uUnderCol * 0.03, uUnder * (1.0 - uMilk) * (1.0 - hot));
          c *= 1.0 - smoothstep(0.18 - 0.08 * uFear.y, 0.95 - 0.15 * uFear.x, r2 * 1.5) * (0.55 + 0.15 * uFear.x);
          // Optical falloff changes how many photons arrive. Electronic
          // gain in a dim room also amplifies the pickup's read noise.
          c = pickup(c * uExposure) * uTint * exp2(vec3(meter.r,0.,meter.g) + meter.b);
          // running for your life, the picture goes in and out: dark from the edges in, with every beat
          c *= 1.0 - uFear.z * mix(0.45, 1.0, smoothstep(0.0, 0.42, r2 * 1.6));
          // holding your breath too long: it closes in from the edges with every pulse, and at the end it is all black
          c *= 1.0 - min(1.0, uBreath * mix(0.7, 1.35, smoothstep(0.0, 0.5, r2 * 1.8)));
          c = video(c);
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
      },
      vertexShader: VS, fragmentShader: RECORD, depthTest: false, depthWrite: false,
    });
    // The deck that plays the tape back lays its own words over it (osd.js).
    this.display = new THREE.ShaderMaterial({
      uniforms: { tMap: { value: this.tape.texture }, uBreath: this.final.uniforms.uBreath, tOsd: { value: null } },
      vertexShader: VS, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D tMap, tOsd;
        uniform float uBreath;
        void main() {
          vec3 rgb = texture2D(tMap,vUv).rgb * (1. - smoothstep(1.,1.4,uBreath));
          vec2 osd = texture2D(tOsd, vUv).rg;
          rgb = mix(rgb, vec3(.01), osd.g * .75);
          rgb = mix(rgb, vec3(.9, .94, .96), osd.r);
          gl_FragColor = vec4(rgb, 1.);
        }`,
    });
    this.paused = false; this.slip = 0;   // slip: the tracking slip's strength, for the sound
    this.glitch = { next: 20 + Math.random()*40, t: 0, length: 0, from: 0, to: 0, height: 20, peak: 0, jump: 0 };
  }
  cut() { this.lastTime = null; }
  // The tape's own faults, from the CPU: now and then the tracking slips and
  // a band of torn lines drifts through the picture for a second or two, and
  // a field jumps a line. Paused, a bar of noise stands in the still frame.
  faults(dt) {
    const g = this.glitch, u = this.record.uniforms;
    g.next -= dt;
    if (g.next <= 0 && g.t <= 0) {
      g.length = .4 + Math.random()*2.2; g.t = g.length;
      g.from = Math.random(); g.to = Math.min(1, Math.max(0, g.from + (Math.random() - .5)*.8));
      g.height = 6 + Math.random()*30; g.peak = .35 + Math.random()*.65;
      g.next = 12 + Math.random()*50;
    }
    let centre = .5, strength = 0, height = 20;
    if (g.t > 0) {
      g.t -= dt;
      const k = 1 - g.t/g.length;
      centre = g.from + (g.to - g.from)*k; height = g.height;
      strength = g.peak * Math.sin(Math.PI*Math.min(1, k)) ** .5;
    }
    this.slip = strength;
    if (this.paused) { centre = .72; strength = .85; height = 9; }
    u.uTrack.value.set(centre, strength, height);
    g.jump = Math.random() < dt*.25 ? (Math.random() < .5 ? -1 : 1) : 0;
    u.uJump.value = g.jump;
  }
  setSize(w, h) {
    this.cut();
    // The tape has a fixed bandwidth even on a high-DPI screen.
    const width = Math.max(2, Math.min(2560, Math.round(576 * w / Math.max(1, h))));
    this.signal.setSize(width, 576);
    this.lastSignal.setSize(width, 576);
    this.tape.setSize(width, 576);
    this.final.uniforms.uSample.value.set(1 / width, 1 / 576);
    this.rtScene.setSize(w, h);
    this.rtContact.setSize(Math.ceil(w/2), Math.ceil(h/2));
    const bw = Math.max(2, w >> 2), bh = Math.max(2, h >> 2);
    this.rtA.setSize(bw, bh); this.rtB.setSize(bw, bh);
    this.bright.uniforms.uPx.value.set(1 / w, 1 / h);
    this.bw = bw; this.bh = bh;
  }
  pass(mat, target) {
    this.quad.material = mat;
    this.r.setRenderTarget(target);
    this.r.render(this.scene, this.cam);
  }
  render(scene, camera, time) {
    const r = this.r;
    this.reflection?.render(r, scene, camera, this.rtScene.width, this.rtScene.height);
    r.setRenderTarget(this.rtScene);
    r.render(scene, camera);
    this.bright.uniforms.tMap.value = this.rtScene.texture;
    this.pass(this.bright, this.rtA);
    for (let i = 0; i < 2; i++) {
      const s = 1 + i * 1.6;
      this.blur.uniforms.tMap.value = this.rtA.texture; this.blur.uniforms.uDir.value.set(s / this.bw, 0);
      this.pass(this.blur, this.rtB);
      this.blur.uniforms.tMap.value = this.rtB.texture; this.blur.uniforms.uDir.value.set(0, s / this.bh);
      this.pass(this.blur, this.rtA);
    }
    const u = this.final.uniforms;
    const a = camera.projectionMatrix.elements;
    this.occlusion.uniforms.uView.value.set(1/a[0], 1/a[5], camera.near * camera.far / (camera.far-camera.near), camera.far / (camera.far-camera.near));
    this.pass(this.occlusion, this.rtContact);
    u.tMap.value = this.rtScene.texture; u.tBloom.value = this.rtA.texture; u.uTime.value = time;
    const dt = this.lastTime == null ? 0 : time - this.lastTime;
    this.lastTime = time;
    const m = this.measure.uniforms;
    m.tLast.value = dt ? this.lastMeter.texture : null; m.uDt.value = dt; m.uTime.value = time;
    this.pass(this.measure, this.meter);
    u.tMeter.value = this.meter.texture;
    [this.meter, this.lastMeter] = [this.lastMeter, this.meter];
    u.uPrevious.value.copy(this.previous).multiply(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
    this.previous.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    u.uShutter.value = dt > 0 ? .013 / dt : 0;
    u.uField.value = Math.floor(time * 50);
    u.tField.value = dt > 0 ? this.lastSignal.texture : null;
    u.uMemory.value = dt > 0 ? Math.exp(-dt*30) : 0;
    this.pass(this.final, this.signal);
    this.record.uniforms.tSignal.value = this.signal.texture;
    this.faults(Math.max(0, dt));
    [this.signal, this.lastSignal] = [this.lastSignal, this.signal];
    this.pass(this.record, this.tape);
    this.pass(this.display, null);
  }
}
