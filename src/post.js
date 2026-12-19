// Small hand-rolled post chain: HDR scene -> bloom (bright pass + separable blur at 1/4 res)
// -> local contact shading from the resolved depth, grade, grain, vignette, tone map.
import * as THREE from 'three';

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
    this.final = new THREE.ShaderMaterial({
      uniforms: {
        tOcclusion: { value: this.rtContact.texture },
        tMap: { value: null }, tBloom: { value: null }, uTime: { value: 0 }, uExposure: { value: 1 },
        uGrain: { value: 0.05 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uBloom: { value: 0.6 },
        uUnder: { value: 0 }, uUnderCol: { value: new THREE.Vector3(0.35, 0.8, 0.85) }, uAspect: { value: 1 },
        uFear: { value: new THREE.Vector3(0, 0, 0) },   // x: being chased, y: the pulse, z: how dark the picture goes right now
        uBreath: { value: 0 },   // out of breath under water: how dark the picture goes right now (1 and over: black)
        uMilk: { value: 0 },     // down in the white of the baths' way out: the water there is not green
      },
      vertexShader: VS, depthTest: false, depthWrite: false,
      fragmentShader: /* glsl */ `
        uniform sampler2D tMap; uniform sampler2D tBloom; uniform float uTime; uniform float uExposure;
        uniform float uGrain; uniform vec3 uTint; uniform float uBloom; uniform float uUnder; uniform vec3 uUnderCol; uniform float uAspect; uniform vec3 uFear;
        uniform float uBreath; uniform float uMilk;
        varying vec2 vUv;
        float h(vec2 p){ p = fract(p * vec2(443.897, 441.423)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
        uniform sampler2D tOcclusion;
        float contact(vec2 p) {
          vec2 offset = .72 / vec2(textureSize(tOcclusion, 0));
          float ao = texture2D(tOcclusion,p + offset).r + texture2D(tOcclusion,p - offset).r;
          offset.y = -offset.y;
          return .25 * (ao + texture2D(tOcclusion,p + offset).r + texture2D(tOcclusion,p - offset).r);
        }
        vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
        void main(){
          vec2 uv = vUv;
          uv += uUnder * vec2(sin(uv.y * 24.0 + uTime * 2.3), cos(uv.x * 19.0 + uTime * 1.9)) * 0.004;
          vec2 d = uv - 0.5;
          float r2 = dot(d, d);
          // a hint of lens: barrel + chromatic fringe toward the corners
          vec2 off = d * r2 * (0.004 + 0.03 * uFear.x + 0.02 * uFear.y);
          vec3 c;
          c.r = texture2D(tMap, uv - off).r; c.g = texture2D(tMap, uv).g; c.b = texture2D(tMap, uv + off).b;
          vec3 b = texture2D(tBloom, uv).rgb;
          c *= contact(uv);
          c += b * uBloom;
          // (under water everything goes green, but a light too bright to look at stays white)
          float hot = smoothstep(1.5, 4.0, max(c.r, max(c.g, c.b)));
          c = mix(c, c * uUnderCol * 1.2 + uUnderCol * 0.03, uUnder * (1.0 - uMilk) * (1.0 - hot));
          c *= uTint * uExposure;
          c *= 1.0 - smoothstep(0.18 - 0.08 * uFear.y, 0.95 - 0.15 * uFear.x, r2 * 1.5) * (0.55 + 0.15 * uFear.x);
          // running for your life, the picture goes in and out: dark from the edges in, with every beat
          c *= 1.0 - uFear.z * mix(0.45, 1.0, smoothstep(0.0, 0.42, r2 * 1.6));
          // holding your breath too long: it closes in from the edges with every pulse, and at the end it is all black
          c *= 1.0 - min(1.0, uBreath * mix(0.7, 1.35, smoothstep(0.0, 0.5, r2 * 1.8)));
          c = aces(c);
          c = pow(c, vec3(1.0 / 2.2));
          float n = h(vUv * vec2(uAspect, 1.0) * 613.0 + fract(uTime * 7.13) * 91.7) - 0.5;
          c += n * uGrain * (1.0 + 1.6 * uFear.x) * (1.15 - dot(c, vec3(0.33)));
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
  }
  setSize(w, h) {
    this.rtScene.setSize(w, h);
    this.rtContact.setSize(Math.ceil(w/2), Math.ceil(h/2));
    const bw = Math.max(2, w >> 2), bh = Math.max(2, h >> 2);
    this.rtA.setSize(bw, bh); this.rtB.setSize(bw, bh);
    this.bright.uniforms.uPx.value.set(1 / w, 1 / h);
    this.bw = bw; this.bh = bh;
    this.final.uniforms.uAspect.value = w / h;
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
    this.pass(this.final, null);
  }
}
