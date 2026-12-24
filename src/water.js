// A travelling patch of the pool surface, in world space. Only two
// heights per sample are needed to propagate a damped wave. The mask
// comes from the same cells as collision, including across chunk seams.
import * as THREE from 'three';
import { CELL, NOWATER } from './genlib.js';
import { makeRng } from './rng.js';
import { clamp, unit } from './kinematics.js';

const RES = 6, CELLS = 24, N = RES*CELLS, DX = CELL/RES, STEP = 1/60;
const COUNT = 384;

export class Waves {
  constructor(chunks) {
    this.chunks = chunks;
    this.height = new Float32Array(N*N);
    this.last = new Float32Array(N*N);
    this.foam = new Float32Array(N*N);
    this.nextFoam = new Float32Array(N*N);
    this.wet = new Uint8Array(N*N);
    this.pixels = new Uint8Array(N*N*4);
    this.level = NOWATER;
  }

  centre(x, z, level) {
    const gx = Math.floor(x/CELL)-CELLS/2, gz = Math.floor(z/CELL)-CELLS/2;
    const dx = (gx-this.gx)*RES, dz = (gz-this.gz)*RES;
    if (level === this.level && Math.max(Math.abs(dx), Math.abs(dz)) < 3*RES) return;
    // Slide by whole cells. Copy in the order that preserves unread rows.
    for (const a of [this.height, this.last, this.foam]) {
      if (level !== this.level || Math.max(Math.abs(dx),Math.abs(dz)) >= N) { a.fill(0); continue; }
      for (let k = 0; k < N; k++) {
        const row = dz < 0 ? N-1-k : k, i = row*N, src = i + dz*N;
        if (src < 0 || src >= N*N) { a.fill(0, i, i+N); continue; }
        a.copyWithin(i+Math.max(0,-dx), src+Math.max(0,dx), src+N+Math.min(0,dx));
        if (dx > 0) a.fill(0, i+N-dx, i+N);
        if (dx < 0) a.fill(0, i, i-dx);
      }
    }
    // Boundary samples are never advanced by the stencil. Don't let
    // an old wave frozen there become a permanent source after a slide.
    for (const a of [this.height, this.last, this.foam]) {
      a.fill(0,0,N); a.fill(0,N*N-N);
      for (let i = 0; i < N*N; i += N) a[i] = a[i+N-1] = 0;
    }
    this.nextFoam.fill(0);
    this.level = level; this.gx = gx; this.gz = gz;
    for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
      const c = this.chunks.cell(gx+i, gz+j, level), k = this.chunks.ci;
      const wet = c && c.F[k] < level && Math.abs(c.wat[k]-level) < .01;
      for (let r = 0; r < RES; r++) {
        const start = (j*RES+r)*N + i*RES;
        this.wet.fill(wet ? 1 : 0, start, start+RES);
      }
    }
  }

  disturb(x, z, radius, strength, froth) {
    const cx = (x-this.gx*CELL)/DX-.5, cz = (z-this.gz*CELL)/DX-.5, r = radius/DX;
    // A depression and a raised rim with equal displaced volumes.
    for (let j = Math.max(1, Math.ceil(cz-r)); j <= Math.min(N-2,cz+r); j++)
      for (let i = Math.max(1, Math.ceil(cx-r)); i <= Math.min(N-2,cx+r); i++) {
        const k = i+j*N, d = ((i-cx)**2+(j-cz)**2)/(r*r);
        if (!this.wet[k] || d >= 1) continue;
        this.last[k] -= strength*(4*d-1)*(1-d)**2;
        this.foam[k] = Math.min(1, this.foam[k]+froth*(1-d)*(.21+2.1*d));
      }
  }

  step() {
    const { height: h, last: a, wet, foam, nextFoam } = this;
    // c = 2.5 m/s, Courant number .5. Reflect at tile (zero normal
    // derivative), absorb at the outer boundary of the moving patch.
    for (let i = N+1; i < N*N-N-1; i++) {
      if (!wet[i] || i%N === 0 || i%N === N-1) continue;
      const y = h[i];
      const l = wet[i-1] ? h[i-1] : y, r = wet[i+1] ? h[i+1] : y;
      const b = wet[i-N] ? h[i-N] : y, f = wet[i+N] ? h[i+N] : y;
      const lap = l+r+b+f - 4*y;
      const edge = Math.min(i%N, N-1-i%N, i/N, N-i/N);
      const v = (y-a[i])*.984 + .25*lap - .0009*y;
      a[i] = clamp((y+v)*Math.min(1,.85+.015*edge), -.22, .22);
      // White water forms on steep, breaking crests. Carry the froth
      // down the slope a fraction of a cell, then let the bubbles burst.
      const fx = clamp((r-l)*2,-.26,.26), fz = clamp((f-b)*2,-.26,.26);
      const ix = fx > 0 ? i+1 : i-1, iz = fz > 0 ? i+N : i-N;
      const old = foam[i] + Math.abs(fx)*(wet[ix] ? foam[ix]-foam[i] : 0)
        + Math.abs(fz)*(wet[iz] ? foam[iz]-foam[i] : 0);
      nextFoam[i] = Math.max(old*.986, Math.min(1, -lap*8 + y*3.2 + Math.abs(v)*3 - .15));
    }
    this.last = h; this.height = a;
    this.foam = nextFoam; this.nextFoam = foam;
  }

  pack() {
    const { height: h, pixels, foam } = this;
    for (let i = N+1; i < N*N-N-1; i++) {
      const k = 4*i;
      pixels[k] = clamp(128 + (h[i+1]-h[i-1])*(64/DX), 0, 255);
      pixels[k+1] = clamp(128 + (h[i+N]-h[i-N])*(64/DX), 0, 255);
      pixels[k+2] = clamp(128 + h[i]*512, 0, 255);
      pixels[k+3] = 255*foam[i];
    }
  }
}

// Spray and entrained air share one draw. Stretch each droplet along
// its projected velocity. Bubbles have a transparent centre and a rim.
function sprayMesh() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0],3));
  g.setIndex([0,1,2,0,2,3]);
  for (const key of ['aDrop','aMotion']) {
    g.setAttribute(key, new THREE.InstancedBufferAttribute(new Float32Array(COUNT*4),4).setUsage(THREE.DynamicDrawUsage));
  }
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uLight: { value: 0 }, uLevel: { value: NOWATER } },
    vertexShader: /* glsl */ `
      attribute vec4 aDrop, aMotion;
      uniform float uLevel;
      varying vec2 vP; varying float vAir, vFade;
      void main(){
        vec4 eye = viewMatrix * vec4(aDrop.xyz,1.);
        vec2 speed = (viewMatrix * vec4(aMotion.xyz,0.)).xy;
        float rate = length(speed);
        vec2 axis = rate > .001 ? speed/rate : vec2(0.,1.);
        vP = position.xy;
        vAir = step(aDrop.w, 0.);
        vFade = aMotion.w * smoothstep(.08,.38,-eye.z);
        // The transparent surface does not write depth. Attenuate spray
        // seen from below and air seen through the surface from above.
        float across = (cameraPosition.y-uLevel)*(vAir*2.-1.);
        vFade *= 1.-.94*smoothstep(-.05,.15,across);
        vec2 size = abs(aDrop.w)*mix(vec2(.56,.75+.42*rate),vec2(1.),vAir);
        eye.xy += mat2(axis.y,-axis.x,axis.x,axis.y)*(size*vP);
        gl_Position = projectionMatrix * eye;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uLight;
      varying vec2 vP; varying float vAir, vFade;
      void main(){
        float d = dot(vP,vP);
        float rim = smoothstep(.22,.76,d);
        float glint = exp(-14.*dot(vP+vec2(.26,-.48),vP+vec2(.26,-.48)));
        float alpha = (1.-smoothstep(.72,1.,d)) * mix(.42,.055,vAir);
        alpha *= 1.+rim*(.7+6.*vAir)+1.4*glint;
        gl_FragColor = vec4(vec3(.64,.88,.94)*uLight*(.63+.64*rim+3.*glint),alpha*vFade);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return mesh;
}

// The initial impact throws up a thin sheet. Give the rim an uneven
// launch speed so it tears into fingers and collapses back into the pool.
function crownMesh(light) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1,1,448,10), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uLight: light, uAge: { value: 0 }, uPower: { value: 0 }, uDrift: { value: new THREE.Vector2() } },
    vertexShader: /* glsl */ `
      uniform float uAge, uPower;
      uniform vec2 uDrift;
      varying vec3 vW;
      varying vec2 vEdge;
      void main(){
        float a = uv.x * 6.2831853, h = uv.y, t = uAge;
        float fold = sin(11.*a+sin(5.*a))*.36 + sin(23.*a)*.27 + sin(37.*a)*.16;
        float vy = uPower*(2.86+1.18*fold+.5*cos(7.*a)+.24*sin(31.*a+3.*h));
        float jet = smoothstep(.72,1.22,uPower)*t*exp(-19.*t);
        float y = max(0., t*(vy-4.905*t) + jet*(9.+7.*fold));
        float r = .33+1.12*t+fold*.105 + h*h*(.09+t*.64)*uPower + .03*sin(5.*h+19.*a);
        vec2 p = vec2(cos(a),sin(a))*r + t*uDrift;
        vW = vec3(p.x, h*y-.05*(1.-h), p.y) + modelMatrix[3].xyz;
        vEdge = vec2(h,y);
        gl_Position = projectionMatrix * viewMatrix * vec4(vW,1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAge, uPower, uLight;
      varying vec3 vW;
      varying vec2 vEdge;
      void main(){
        vec3 n = normalize(cross(dFdx(vW),dFdy(vW)));
        float glint = pow(1.-abs(dot(n,normalize(cameraPosition-vW))),3.);
        vec3 p = vW*vec3(73.,47.,69.);
        p += 2.4*sin(p.zxy*.52)+1.4*cos(p.yzx*1.3);
        float lace = .5*sin(p.x+p.y) + .5*cos(p.z-p.y);
        // Thin out the sheet near the tips, punching holes through
        // the film and leaving narrow strands between them.
        float fine = sin(2.6*p.z + p.x + 1.7*sin(p.y)) * cos(2.8*p.x-p.y);
        float edge = vEdge.x + .14*lace + .09*fine;
        float rim = smoothstep(.68,.92,edge);
        float tear = smoothstep(.17,.43,uAge/uPower);
        float alpha = (.47+.3*lace+.28*rim)*smoothstep(0.,.12,vEdge.y)
                    * (1.-smoothstep(.85,1.,edge)) * (1.-smoothstep(.95,1.,vEdge.x))
                    * smoothstep(-.8,-.25,lace+.36*fine-.32*rim)
                    * (1.-smoothstep(.42,.85,tear-.23*lace));
        alpha *= smoothstep(-.07,.12,cameraPosition.y-vW.y+vEdge.y*vEdge.x);
        gl_FragColor = vec4(uLight*vec3(.62,.85,.95)*(.52+.38*rim+glint+.24*lace),alpha);
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = 2.5;
  mesh.material.forceSinglePass = true;
  return mesh;
}

export class Water {
  constructor(scene, chunks) {
    this.waves = new Waves(chunks);
    this.spray = sprayMesh();
    this.crown = crownMesh(this.spray.material.uniforms.uLight);
    scene.add(this.spray, this.crown);
    this.drops = Array.from({ length: COUNT }, () => ({ life: 0 }));
    this.rand = makeRng(1964);
    this.texture = new THREE.DataTexture(this.waves.pixels,N,N);
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    this.patch = new THREE.Vector4();
    for (const mat of [chunks.waterMat,chunks.worldMat]) {
      mat.uniforms.uWaves.value = this.texture;
      mat.uniforms.uPatch.value = this.patch;
    }
    this.reset();
  }
  reset() {
    this.waves.level = NOWATER;
    this.patch.set(0,0,NOWATER,0);
    this.spray.visible = this.crown.visible = false;
    this.spray.geometry.instanceCount = 0;
    this.time = this.remaining = this.next = this.wake = this.trappedAir = this.wash = 0;
    this.pull = null;
    for (const d of this.drops) d.life = 0;
  }
  scatter(p, x, y, z, power, bubbles = false, count = (bubbles ? 64 : 160)*power) {
    // At a wall a hand can reach past the last wet sample. The wave
    // still reaches the edge, but spray must originate in the water.
    const w = this.waves;
    const cell = Math.floor((x-w.gx*CELL)/DX) + N*Math.floor((z-w.gz*CELL)/DX);
    if (!w.wet[cell]) return;
    const r = this.rand;
    for (let i = 0; i < count; i++) {
      const d = this.drops[this.next++ % COUNT];
      const angle = r()*Math.PI*2, dx = Math.cos(angle), dz = Math.sin(angle);
      const speed = (.45+2.1*r())*power, radius = .11 + .16*r();
      d.x = x + radius*dx; d.z = z + radius*dz;
      d.y = y + (bubbles ? -.08-r()*.5 : .015);
      d.vx = dx*speed + p.vx*.48; d.vz = dz*speed + p.vz*.48;
      d.vy = bubbles ? r()*.72*Math.min(0,p.vy)-power*r()*3 : (.8+4.8*r())*power;
      if (!bubbles && power > 1) d.vy += (power-1)*12*r();
      d.size = (.004 + .021*r()**3)*Math.sqrt(power)*(bubbles ? -1 : 1);
      d.life = 1.65;
    }
  }
  particles(dt) {
    const { aDrop, aMotion } = this.spray.geometry.attributes, w = this.waves;
    let n = 0;
    for (const d of this.drops) {
      if (d.life <= 0) continue;
      d.life -= dt;
      const air = d.size < 0;
      if (air) {
        d.vy += (.48-d.vy)*(1-Math.exp(-dt*5));
        d.vx *= Math.exp(-dt*4); d.vz *= Math.exp(-dt*4);
      } else d.vy -= 9.81*dt;
      d.x += dt*d.vx; d.y += dt*d.vy; d.z += dt*d.vz;
      const c = w.chunks.cell(Math.floor(d.x/CELL), Math.floor(d.z/CELL), d.y), i = w.chunks.ci;
      if (!c || d.y < c.F[i] || d.y > c.C[i] || (air && c.wat[i] !== w.level)) { d.life = 0; continue; }
      if (air ? d.y >= w.level : d.y <= w.level) {
        if (Math.abs(d.size) > .016 && c.wat[i] === w.level) w.disturb(d.x,d.z,.14,.006,.2);
        d.life = 0;
        continue;
      }
      aDrop.setXYZW(n, d.x,d.y,d.z,d.size);
      aMotion.setXYZW(n++, d.vx,d.vy,d.vz,unit(d.life*4));
    }
    this.spray.visible = n > 0;
    this.spray.geometry.instanceCount = n;
    if (n) aDrop.needsUpdate = aMotion.needsUpdate = true;
  }
  // a drop falling into still water in front of `p`, who is not in it (happenings.js)
  drop(x, z, level, p) {
    const w = this.waves;
    w.centre(p.x, p.z, level);
    w.disturb(x, z, .34, .08, .25);
    this.scatter({ vx: 0, vz: 0 }, x, level, z, .12, false, 5);
    this.remaining = 5;
  }
  // The hand catches water out in front, sweeps wide under load, then
  // sheds a fan of spray as it leaves the water beside the hip.
  stroke(p) {
    const s = this.pull, u = s.age * STEP / .32;
    const load = Math.sin(Math.PI*u);
    const side = s.side*(.29 + .20*load);
    const reach = .75 - (.52 + .54*s.power)*u;
    const x = p.x + side*s.cos - reach*s.sin, z = p.z - side*s.sin - reach*s.cos;
    const w = this.waves;
    if (!s.age) {
      w.disturb(x,z,.5,.047*s.power,1.35*s.power);
      this.scatter(p,x,w.level,z,.44*s.power,false,46);
    } else if (s.age % 3 === 0) {
      w.disturb(x,z,.35,.017*s.power*load,.82*s.power);
      this.scatter(p,x,w.level,z,(.23+.16*u)*s.power,false,9);
    }
    s.age++;
    if (s.age * STEP >= .32) this.pull = null;
  }
  update(dt, p, light) {
    const w = this.waves;
    const wet = (p.swimming || p.waterDepth > .02) && !p.climb;
    const near = wet && p.eyeY() > p.waterLevel-.36;
    this.wash = Math.max(0,this.wash-dt*4.5);
    // A shoe or hand can reach the water before the centre of the body.
    for (const e of p.events) {
      const x = e.x ?? p.x, z = e.z ?? p.z;
      let level = e.level ?? p.waterLevel;
      if (e.type === 'step' && e.depth > .03) {
        const c = w.chunks.cell(Math.floor(x/CELL), Math.floor(z/CELL), p.y);
        if (!c) continue;
        level = c.wat[w.chunks.ci];
      } else if (!wet && e.level === undefined) continue;
      if (level === NOWATER) continue;
      w.centre(x,z,level);
      if (e.type === 'splash' || e.type === 'swimIn') {
        const power = .5+.72*unit(e.v/9);
        const u = this.crown.material.uniforms;
        this.crown.position.set(x,level,z);
        this.crown.visible = true;
        u.uPower.value = power; u.uAge.value = 0;
        u.uDrift.value.set(p.vx*.37,p.vz*.37);
        const radius = .61 + .43*power;
        w.disturb(x,z,radius,.089*power,1.6);
        // The cavity closes unevenly around the body. Break up the rim
        // before it expands across the pool.
        for (let i = 0; i < 7; i++) {
          const angle = (i+this.rand()*.55)*Math.PI*2/7, r = radius*(.48+.38*this.rand());
          w.disturb(x+r*Math.cos(angle),z+r*Math.sin(angle),.27+.24*this.rand(),.034*power,.94);
        }
        this.scatter(p,x,level,z,power);
      } else if (e.type === 'step' && e.depth > .03) {
        w.disturb(x,z,.45,.045*e.force,.98);
        this.scatter(p,x,level,z,.33*unit(e.force));
      } else if (e.type === 'dive' || e.type === 'bubbles') {
        if (e.type === 'dive') {
          w.disturb(x,z,.74,.056,1.3);
          this.trappedAir = 210*unit((e.v-3)/12);
          this.wash = unit(e.v/11);
        }
        // The cavity closes at the waterline even if the body has
        // travelled another half metre by the end of this frame.
        const dive = e.type === 'dive', reach = dive ? .58 : .38;
        this.scatter(p,x-reach*Math.sin(p.yaw),dive ? level : p.eyeY(),
          z-reach*Math.cos(p.yaw),dive ? 1 : .22,true);
      } else if (e.type === 'surface' || e.type === 'climb' || e.type === 'haul' || e.type === 'kick') {
        const up = e.type === 'surface';
        w.disturb(x,z,up ? .97 : .85,up ? -.079 : .073,1.5);
        this.scatter(p,x,level,z,up ? .69 : .61);
        // Both shoulders break through, or both hands push off the lip.
        for (const side of [-.38,.38]) {
          const dx = side*Math.cos(p.yaw), dz = -side*Math.sin(p.yaw);
          w.disturb(x+dx,z+dz,.47,.041,1.15);
          this.scatter(p,x+dx,level,z,.41,false,26);
        }
      } else if (near && e.type === 'stroke') {
        this.pull = { age: 0, power: .46+.54*e.v, side: e.left ? -1 : 1,
          cos: Math.cos(p.yaw), sin: Math.sin(p.yaw) };
      } else if (near && e.type === 'tread') {
        w.disturb(x,z,.68,.022,.56);
      } else continue;
      this.remaining = 5;
    }
    // A hard entry traps air in the clothes. Shed it by time and distance
    // travelled, letting bubbles peel away from the sinking body.
    if (!p.under) this.trappedAir = 0;
    if (this.trappedAir >= 1) {
      const left = this.trappedAir*Math.exp(-dt*(.45+.07*Math.max(0,-p.vy)));
      const count = Math.floor(this.trappedAir)-Math.floor(left);
      this.trappedAir = left;
      if (count) this.scatter(p,p.x-.48*Math.sin(p.yaw),p.eyeY()-.28,p.z-.48*Math.cos(p.yaw),.58,true,count);
    }
    if (!near || !p.swimming || w.level !== p.waterLevel) this.pull = null;
    const moving = near && p.swimming && p.speed > .2;
    if (moving) {
      w.centre(p.x,p.z,p.waterLevel);
      this.remaining = 5;
    }
    if (this.remaining <= 0) return;
    this.remaining -= dt;
    if (this.remaining <= 0) { this.reset(); return; }
    w.centre(p.x,p.z,w.level);
    this.patch.set(w.gx*CELL,w.gz*CELL,w.level,1/(N*DX));
    this.spray.material.uniforms.uLight.value = light;
    this.spray.material.uniforms.uLevel.value = w.level;
    if (this.crown.visible) {
      const u = this.crown.material.uniforms;
      if ((u.uAge.value += dt) > .44*u.uPower.value) this.crown.visible = false;
    }
    this.time += dt;
    while (this.time >= STEP) {
      this.time -= STEP;
      // Sample the path on the wave clock. At a sprint a slow frame
      // can cross two wake samples between pictures.
      if (moving && (this.wake -= STEP*p.speed) <= 0) {
        const x = p.x-this.time*p.vx, z = p.z-this.time*p.vz;
        const speed = Math.hypot(p.vx,p.vz), ahead = .31/Math.max(.2,speed);
        const power = unit(speed/3);
        w.disturb(x+ahead*p.vx,z+ahead*p.vz,.64,-.024*power,.17*power);
        w.disturb(x-ahead*p.vx,z-ahead*p.vz,.49,.026*power,.72*power);
        this.wake += .15;
      }
      if (this.pull) this.stroke(p);
      this.particles(STEP);
      w.step();
    }
    w.pack();
    this.texture.needsUpdate = true;
  }
}
