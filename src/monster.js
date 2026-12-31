// The thing that follows you. A dark body that floats wherever there is air for it, and twelve
// long legs that are not animated by anyone: each foot stays planted where it is until the body
// has left it behind, then looks for the next thing in reach — floor, wall or ceiling, as far out
// as the leg goes, and toward where the body is heading — and goes there. Two-bone IK does the
// rest, bending each knee whichever way there is room for it. Light dies around it.
//
// It waits in several places at once, all round you, 20 to 50 m off, each one somewhere that would come
// into view if you went on a little or turned your head, and with light on it or behind it. They are only
// places (`posts`: a few numbers each): a moment before you could see one, it is there, with all its
// legs. The first that you see is the one it was in, and there never were any others.
//
// None of them is anywhere you have had in the picture in the last while (`shown`): what you have just looked
// at and found empty stays empty. Rather they are in the corners of the rooms you are heading for.
//
// Then lights come on in the front of it, round and white and in no order; it moves, sideways, until it stands
// somewhere about the middle of what you are looking at; and it comes. The less you look at it, the longer that
// takes (two seconds at most).
//
// It is meant to be fair (see TUNE): it never comes into view by itself, it is never first seen
// from close by, it never comes from behind you (it is where you have just looked), it does nothing until
// you have looked at it (at any of it: one leg is enough), after the first lunge it is always a little
// slower than you are, and when it gives up it goes while nobody is looking.
//
// It never goes into water: its body keeps clear of the surface and its feet stand on it. So it
// cannot reach a head under water. If you go under while it hunts you, it comes over the water
// above you and waits there, low over the surface, following you wherever you swim, and it does
// not tire, lose you or give up while it waits (the one exception to the rules above). Come up
// within its reach and it has you. Stay down and it keeps waiting.
//
// Balls (the playground) are different: they hide you, but they do not keep it off. It does not go
// into them either, but its legs do. If you are under them and keep still it does not know where
// you are: it comes to where it last heard you, feels about over it for a while, and goes. Move,
// and it hears them roll. And nothing can take hold of somebody going down a slide.
import * as THREE from 'three';
import { groundOf } from './relief.js';
import { LEVELS } from './worldgen.js';
import { CELL, wade, openTo, through, ballPace, storeyAt } from './genlib.js';
import { Nav, RV, GAP } from './nav.js';
import { FAR } from './materials.js';
import { raycast } from './solid.js';
import { pipesAt, within, crossed } from './pipes.js';

export const TUNE = {
  first: [18, 14],        // seconds into a level before it can turn up: base, random extra
  again: [55, 50],        // after a chase
  posts: 6,               // in so many places at once it waits ...
  lurk: [20, 50],         // ... this far from you (m): never first seen from closer, and unseen it is not there any more if you come closer
  stroll: [14, 9],        // ... each to be seen from somewhere you could be in a moment: so far from here (m), and on round a corner from there
  heading: 5,             // the way you have been going and looking is that of the last so many seconds: most of them are that way
  recall: 12,             // none of them anywhere that was in the picture in the last so many seconds ...
  nook: [0.75, 1.4, 9],   // ... and this often it is pushed into the corner of wherever it is: so far from its walls (m), if there are any within so far (m)
  bright: 0.45,           // so much of the baked light (0..1) on it and behind it is as good as any: it is black, and that is what shows it
  hunger: 25,             // ... but it takes darker places too, any at all when nobody has seen it for so long (s)
  stale: 40,              // a place is good for so long (s)
  lead: [0.5, 1.0],       // it is there with all its legs when you could see it from where you will be in so long (s) ...
  turning: [0.35, 0.3],   // ... and when it is so near the edge of the picture (rad), or as near as you turn in so long (s)
  crouch: [0.5, 5, 5],    // where the walls stop at the chest it lies behind them: this high (m), if this many ways out of twelve come to such a wall within so far (m)
  nest: 0.6,              // where rooms are nested in rooms, how often it is in the innermost
  notice: 0.2,            // seconds in view (any of it) before it counts as seen
  stare: [2, 0.25],       // then this long before it comes: nobody looks its way, or it is looked straight at
  middle: [0.5, 0.8],     // ... straight at is anywhere in the middle of the picture, so much of its width and of its height; outside of so much it is not looking at all
  centre: [15, 26],       // meanwhile it goes to that part of the picture: this fast (m/s), at most so far (m) ...
  keep: 23,               // ... never nearer to you than it was, or than this (m)
  rear: 0.2,              // it screams first, then it comes
  approach: [25, 8, 12],  // seen from further than this, it first closes in at this speed (m/s), for at most so long (s)
  boostSpeed: 9.0, boostTime: 1.8, boostStop: 7,   // the lunge: only while you watch, never closer than this
  chaseSpeed: 5.7,        // the player runs at 6.0 while chased (player.boost)
  tireAfter: 16, tireRate: 0.05, tireMax: 0.9,   // it flags: slower by so much a second, after so long
  catchDist: 1.5, catchHigh: 1.8,   // it has you: this close (m, across), and no further above or below your chest
  loseDist: 42, loseSight: [10, 24], loseTime: [26, 15],  // it gives up: this far (or 8 m further than it began), [after seconds (unsighted / in all), if further than]
  playerBoost: 1.2,
  climb: [0.55, 0.5],     // over an edge you would have had to walk round: this much speed, for so long (s)
  corner: [0.6, 0.6, 0.35],   // a turn sharper than this (cosine): it has its legs to bring round, as you have your feet: this much speed, for so long (s)
  cramped: [3.2, 0.8, 0.75],   // under a ceiling lower than this (m), with a wall closer than this (m) either way (a doorway, a corridor of flats), its legs cannot reach out ahead: this much speed
  wall: [5, 34, 1.0, 3],  // someone climbing: it feels its way after them, slower the nearer it is, from its full speed this far off (m, the second) down to this near (the first), where it makes so much (m/s); and on for at most so long (s) after they are off the wall
  drop: [1.5, 0.35, 1.5], // someone who has just gone over an edge higher than this (m) had to pick themselves up at the bottom: it feels its way down after them as it does after a climber, for so long (s) per metre, at most so long
  dry: 0.8,               // over water its body keeps this high above the surface (it never goes in; its feet stand on it)
  safe: 0.2,              // it cannot reach a head whose eyes are this far (m) under the surface ...
  campY: 0.9,             // ... so it camps: hovers this high over the water above the diver, as fast as it chases, never tiring ...
  campHold: 0.6,          // ... and on for this long (s) after the head is up again, if it is out of reach
  balls: [2.5, 20, 1.25], // someone wading in balls gets on slower than it does, so it comes slower too, as with someone on a wall: its full speed this far off (m, the second), down to this near (the first), where it makes so much (m/s)
  hush: 0.7,              // under them and this long (s) without moving, you are hidden from it ...
  sniff: [7, 5, 2.4],     // ... and it feels about where it last heard you for so long (s, random extra), this high over the balls (m), and then gives up
  legs: [[6.2, 7.0, 0.9], [5.0, 6.0, 0.82], [4.0, 4.8, 0.7]],    // three kinds of leg: length (m) and how far out it likes to reach
  aura: 8,                // the darkness it carries (radius, m; see materials.js)
};

const NLEG = 12;
const UP = new THREE.Vector3(0, 1, 0);
const POLES = [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2, Math.PI];
const PROBES = [[0, 0, 0], [1.8, 0.2, 0], [-1.8, 0.2, 0], [0, 0.2, 1.8], [0, 0.2, -1.8], [0, 1.0, 0]];   // around the body
const LOW = [[0, 0, 0], [0.6, 0, 0], [-0.6, 0, 0], [0, 0, 0.6], [0, 0, -0.6], [0, 0.5, 0]];   // ... when it lies down
const SIZE = 1.25;        // the body
// "out of sight" is judged from anywhere this close to the lens (m): standing still, the operator
// still sways and breathes, and that alone must never uncover it
export const WIDE = 0.06;
// (at half and all of it, across and up: a leg can show through a gap narrower than WIDE)
const SWAY = [[1, 0], [-1, 0], [0, 1], [0, -1], [.5, 0], [-.5, 0], [0, .5], [0, -.5], [.7, .7], [-.7, .7], [.7, -.7], [-.7, -.7]];
// where to stand to be in the middle of the picture (0: where that part of it begins, -1: right in the middle, 1: no nearer to it than it is), and so
// much nearer or further off (m)
const MARKS = [-.3, -1, .15, .4, .7, 1].flatMap((f) => [0, 2, -2, 5, -5, 9, 14, -9].map((r) => [f, r]));
// The lights in the front of it: so many, and how large each is (m, at its largest). The first few can be seen from anywhere
const LIGHTS = [.1, .068, .082, .05, .06, .036, .043, .028, .038, .022, .031, .018, .025, .016];
const HAZE = 3.0;         // the dark air around it (radius, m)
const rnd = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// how high the body floats in a band of air from lo to hi: halfway between floor and ceiling,
// but under a ceiling higher than HIGH it keeps to 2.9 m up
const HIGH = 5.8;
export function hover(lo, hi) {
  return Math.max(lo + 0.5, Math.min(hi - 0.62, lo + Math.min(HIGH / 2, (hi - lo) / 2)));
}
const alt = (n) => hover(n.y, n.h);

// A chitin sheath with a corded root and a fine overlapping cuff at the
// joint. The axis still runs from y=0 to 1, exactly the segment tested by IK.
function sheath(start, end) {
  // Return to the axis at both ends, including the exposed tip of the foot.
  const section = [[0,0],[0,.77],[.035,.97],[.08,1],[.12,.87],[.135,.94],[.15,.82],
    [.28,.86],[.53,.73],[.78,.74],[.89,.8],[.91,1],[.94,.97],[.945,.84],[1,.8],[1,0]];
  const profile = section.map(([y, scale]) => new THREE.Vector2((start + (end - start) * y) * scale, y));
  const g = new THREE.LatheGeometry(profile, 12);
  const a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const y = a.getY(i), r = .91 + .09 * Math.cos(Math.floor(i / profile.length) * Math.PI + y * 4.);
    a.setXYZ(i, a.getX(i) * r, y, a.getZ(i) * r);
  }
  g.computeVertexNormals();
  return g;
}

function darkMaterial(fog, writhe) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uWrithe: { value: writhe }, 
      uFarCol: fog.uFarCol || { value: new THREE.Vector3() }, uFar: fog.uFar || { value: new THREE.Vector2(...FAR) },
    },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uWrithe;
      varying vec3 vV;
      void main(){
        vec3 p = position;
        if (uWrithe > 0.0) {
          vec3 n = normalize(position);
          float t = uTime;
          float a = sin(dot(n, vec3(3.1, 1.7, -2.3)) * 2.0 + t * 2.3) * sin(dot(n, vec3(-1.3, 4.1, 2.9)) * 1.6 - t * 1.7);
          float b = sin(dot(n, vec3(7.0, -5.0, 3.0)) + t * 4.9) * sin(dot(n, vec3(2.0, 6.0, -7.0)) - t * 3.7);
          float c = pow(abs(sin(dot(n, vec3(11.0, 13.0, -9.0)) + t * 6.3)), 6.0);
          float fold = sin(n.z * 49. + n.x * 5. + b) * smoothstep(.1,.8,n.z);
          p *= 1. + .044 * fold;
          // (the front plate keeps still)
          p += n * uWrithe * smoothstep(-.62, -.13, n.z) * (a * 0.5 + b * 0.22 + c * 0.4);
        }
        vec4 w = modelMatrix * vec4(p, 1.0);
        vV = cameraPosition - w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uFarCol; uniform vec2 uFar;
      varying vec3 vV;
      void main(){
        // pure black: no light, no shade, no fog, nothing on its skin; only its outline moves.
        // Far off, past where the world is drawn, it goes where the world goes
        gl_FragColor = vec4(uFarCol * smoothstep(uFar.x, uFar.y, length(vV)), 1.0);
      }`,
  });
}

// the air around it: a camera-facing smudge of darkness that never quite holds still
function hazeMaterial(fog) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uAmt: { value: 0 }, uTime: { value: 0 }, uFar: fog.uFar || { value: new THREE.Vector2(...FAR) } },
    vertexShader: /* glsl */ `varying vec2 vP; varying float vD;
      void main(){ vP = position.xy * 2.0; vec4 w = modelMatrix * vec4(position, 1.0); vD = length(cameraPosition - w.xyz);
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform float uAmt; uniform float uTime; uniform vec2 uFar; varying vec2 vP; varying float vD;
      void main(){
        float r = length(vP), a = atan(vP.y, vP.x);
        float w = sin(a * 3.0 + uTime * 0.9 + r * 5.0) * sin(a * 5.0 - uTime * 1.3 - r * 3.0);
        float k = pow(max(0.0, 1.0 - r * (0.92 + 0.12 * w)), 1.5);
        gl_FragColor = vec4(0.0, 0.0, 0.0, clamp(k * uAmt, 0.0, 0.93) * (1.0 - smoothstep(uFar.x, uFar.y, vD)));
      }`,
  });
}

// What it has instead of a face: round lights, plain white, all sizes, that wander over the front of it, each on a slow way of its own, over one
// another and apart again; some swell while others go out. Never an eye, nor two that belong together. Flat, facing whoever looks, and all of
// it worked out in the shader. The first few are never smaller than a dot of the picture (uDot: rad), or nobody would see them from 45 m on a telephone.
// uOpen: 0 dark, 1 lit, more is wide
function face(fog) {
  const q = [], r = [], w = [], index = [];
  LIGHTS.forEach((size, k) => {
    const h = [rnd(0, 6.283), rnd(0, 6.283), rnd(.55, 1.25), rnd(.55, 1.25)], late = k ? rnd(.05, .7) : 0;
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { q.push(a, b, 0); r.push(size, late, Math.max(0, 1 - k * .13)); w.push(...h); }
    index.push(4 * k, 4 * k + 1, 4 * k + 2, 4 * k, 4 * k + 2, 4 * k + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); g.setAttribute('r', new THREE.Float32BufferAttribute(r, 3)); g.setAttribute('w', new THREE.Float32BufferAttribute(w, 4));
  g.setIndex(index);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uOpen: { value: 0 }, uTime: { value: 0 }, uDot: { value: .0021 }, uFar: fog.uFar || { value: new THREE.Vector2(...FAR) } },
    vertexShader: /* glsl */ `
      attribute vec3 r; attribute vec4 w; uniform float uOpen, uTime, uDot; varying vec4 vC; varying float vD;
      void main(){
        float t = uTime * .55;
        // where it has wandered to, on the front of the two masses, whichever is in front there, just clear of its skin
        vec2 p = vec2(sin(t * w.z + w.x) + .55 * sin(t * w.w * 1.9 + w.y * 2.), sin(t * w.w + w.y) + .55 * sin(t * w.z * 1.7 - w.x * 2.)) / 1.05;
        p /= max(1., length(p)); p = vec2(.31 * p.x, -.07 + .32 * p.y);
        vec2 a = p / vec2(.4, .328), b = (p + vec2(0., .2)) / vec2(.24, .288);
        float z = -.52 * sqrt(max(0., 1. - dot(a, a)));
        if (dot(b, b) < 1.) z = min(z, -.36 - .24 * sqrt(1. - dot(b, b)));
        vec4 c = viewMatrix * modelMatrix * vec4(p, z - .04 - .14 * max(0., uOpen - 1.), 1.);
        float d = length(c.xyz), swell = sin(t * 1.3 * w.w + w.x * 3.) + .5 * sin(t * 2.9 * w.z + w.y);
        // (each comes on in its own time; and later on some go out, and come again somewhere else)
        float on = clamp((uOpen - r.y * .7) / .3, 0., 1.), size = mix(max(.72, .8 + .2 * swell), smoothstep(-1.2, .3, swell) * (.85 + .1 * swell), step(r.z, .5));
        float R = max(r.x * size * (1. + .7 * max(0., uOpen - 1.)), r.z * uDot * d) * smoothstep(0., .6, on), soft = 2.6;
        vC = vec4(position.xy * soft, on * smoothstep(.05, .4, size), min(.45, .0011 * d / max(R, .001))); vD = d;
        c.xy += position.xy * R * soft;
        c.xyz *= 1. - .13 / d;
        gl_Position = on * size > .01 ? projectionMatrix * c : vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: /* glsl */ `
      precision highp float; uniform vec2 uFar; varying vec4 vC; varying float vD;
      void main(){
        // a disc, evenly bright from edge to edge; and what the lens makes of something that bright, round it
        float l = length(vC.xy), disc = 1. - smoothstep(1. - vC.w, 1. + vC.w, l), glare = .13 * pow(max(0., 1. - l / 2.6), 2.);
        gl_FragColor = vec4(vec3(2.3, 2.35, 2.4), max(disc, glare) * vC.z * (1. - smoothstep(uFar.x, uFar.y, vD)));
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = 3;   // (over the dark air around it)
  return m;
}

export class Monster {
  // fog: the world material's uniforms (shared, so it sits in the same air)
  constructor(scene, chunks, fog) {
    this.chunks = chunks;
    this.nav = new Nav(chunks, { fly: true });
    this.enabled = true;
    this.events = [];
    this.state = 'none'; this.cool = 60;
    this.posts = []; this.post = this.coming = this.asked = null; this.next = 0; this.seekT = 0; this.hungry = 0; this.spin = 0; this.lastYaw = 0;   // the places it might be in
    this.lit = 0;     // how far its lights are on
    this.x = 0; this.z = 0; this.by = 0; this.fy = 0; this.room = 2.6; this.yaw = 0; this.vx = 0; this.vz = 0; this.speed = 0;
    this.panic = 0; this.threat = 0; this.dist = 1e9; this.los = false; this.vis = false; this.hidden = false;
    this.aura = 0; this.auraPos = new THREE.Vector3();   // read by main.js for the world shader; it outlasts the body
    this.time = Math.random() * 100;
    this.path = null; this.pi = 0; this.steer = 0; this.direct = false; this.cam = null;
    this.goal = new THREE.Vector3();
    // where you have been going and looking: one sample a quarter second, TUNE.heading seconds of them
    this.way = new Float32Array(Math.round(TUNE.heading * 4) * 2); this.wayN = 0; this.wayT = 0;
    // what they have had in the picture: from where, which way, and when last (`remember`)
    this.views = [];
    this.hit = { x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, d: 0 };

    const g = (this.group = new THREE.Group());
    g.visible = false;
    scene.add(g);
    this.matBody = darkMaterial(fog, 0.13);
    this.matLeg = darkMaterial(fog, 0);
    this.body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 12), this.matBody);
    this.body.scale.set(1, 0.82, 1.3);
    this.body.frustumCulled = false;
    this.core = new THREE.Group();
    this.core.scale.setScalar(SIZE);
    this.core.add(this.body);
    // a second, smaller mass slung under the front of the first
    this.maw = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 8), this.matBody);
    this.maw.position.set(0, -0.2, -0.36); this.maw.scale.set(1, 1.2, 1); this.maw.frustumCulled = false;
    this.core.add(this.maw);
    this.hump = new THREE.Mesh(new THREE.IcosahedronGeometry(0.27, 8), this.matBody);
    this.hump.position.set(0.09, 0.2, 0.33); this.hump.scale.set(1.1, 0.8, 1.2); this.hump.rotation.set(0.7, 1.9, 0.3); this.hump.frustumCulled = false;
    this.core.add(this.hump);
    this.face = face(fog);
    this.core.add(this.face);
    g.add(this.core);
    this.haze = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), hazeMaterial(fog));
    this.haze.scale.setScalar(HAZE * 2); this.haze.frustumCulled = false; this.haze.renderOrder = 2;
    g.add(this.haze);

    // legs: three bones each (the third is a kink in the shin, bent the wrong way), no two alike.
    // Most are very long and reach as far as they can, so there is always a foot on the floor or
    // the ceiling a long way from the body.
    const cyl = (r0, r1) => { const g = new THREE.CylinderGeometry(r1, r0, 1, 7); g.translate(0, 0.5, 0); return g; };
    const femur = sheath(0.13, 0.086), tibia = sheath(0.086, 0.056), tarsus = sheath(0.056, 0.007), strand = cyl(0.016, 0.002), tail = cyl(0.024, 0.003);
    const knob = new THREE.IcosahedronGeometry(0.1, 2);
    this.legs = [];
    for (let i = 0; i < NLEG; i++) {
      const role = [0, 2, 0, 1][i % 4];                      // reaches down, up or out by preference
      const kind = TUNE.legs[i % 3];
      const len = rnd(kind[0], kind[1]);
      const L = {
        az: ((i + 0.5) / NLEG) * Math.PI * 2 + rnd(-0.3, 0.3), role, hy: (role === 0 ? -0.14 : role === 2 ? 0.14 : 0) + rnd(-0.05, 0.05),
        len, pref: kind[2], l1: len * rnd(0.42, 0.5), l2: 0,
        foot: new THREE.Vector3(), n: new THREE.Vector3(0, 1, 0), a: new THREE.Vector3(), b: new THREE.Vector3(), nb: new THREE.Vector3(0, 1, 0),
        off: new THREE.Vector3(), tip: new THREE.Vector3(), knee: new THREE.Vector3(), hock: new THREE.Vector3(), hip: new THREE.Vector3(),
        t: 1, dur: 0.15, lift: 0.3, slack: 0.4, theta: 0, bias: rnd(-1.0, 1.0), kink: rnd(0.04, 0.09) * len, split: rnd(0.45, 0.65),
        ph: Math.random() * 10, tw: rnd(5, 11), th: rnd(0.85, 1.2) * (len / 5.6) ** 0.5,
        m1: new THREE.Mesh(femur, this.matLeg), m2: new THREE.Mesh(tibia, this.matLeg), m3: new THREE.Mesh(tarsus, this.matLeg),
        mk: new THREE.Mesh(knob, this.matLeg), mh: new THREE.Mesh(knob, this.matLeg),
      };
      L.l2 = len - L.l1; L.theta = L.bias;
      for (const m of [L.m1, L.m2, L.m3, L.mk, L.mh]) { m.frustumCulled = false; g.add(m); }
      L.mk.scale.setScalar(L.th * 0.9); L.mh.scale.setScalar(L.th * 0.55);
      this.legs.push(L);
    }
    // strands that hang from it and are dragged along behind
    this.strands = [];
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2, r = rnd(0.05, 0.3);
      const S = { lx: Math.sin(a) * r, lz: Math.cos(a) * r * 1.25, ly: -rnd(0.12, 0.26), seg: rnd(0.3, 0.7), p: [], q: [], m: [] };
      for (let k = 0; k < 3; k++) { S.p.push(new THREE.Vector3()); S.q.push(new THREE.Vector3()); }
      for (let k = 0; k < 2; k++) { const m = new THREE.Mesh(k ? strand : tail, this.matLeg); m.frustumCulled = false; g.add(m); S.m.push(m); }
      this.strands.push(S);
    }
    this.wide = 0;   // see WIDE: set while it judges whether it would stay hidden
    this._v = new THREE.Vector3(); this._u = new THREE.Vector3(); this._w = new THREE.Vector3(); this._d = new THREE.Vector3(); this._k = new THREE.Vector3();
    this._a = new THREE.Vector3(); this._b = new THREE.Vector3(); this._n = new THREE.Vector3();
    this._m = new THREE.Vector3(); this._f = new THREE.Vector3(); this._g = new THREE.Vector3(); this._h = new THREE.Vector3(); this._j = new THREE.Vector3();
  }

  // all the open air there is round it, rooms and gym, as cells (chunks.js)
  get air() { return this.chunks.air || this.chunks; }
  get active() { return this.state !== 'none'; }
  get staring() { return this.state === 'spot'; }   // (you have seen it, and it is still coming into the middle of the picture)
  get chasing() { return this.state === 'chase'; }
  get camping() { return this.state === 'chase' && this.camp; }   // (still a chase: no pausing, no letting up)

  // a new level: it is not here yet
  reset(level = 0) {
    this.remove();
    this.cool = TUNE.first[0] + Math.random() * TUNE.first[1] + (LEVELS[level].calm || 0);
    this.panic = 0; this.threat = 0; this.aura = 0;
    this.way.fill(0); this.wayN = 0; this.views.length = 0; this.bound = null; this.posts.length = 0; this.hungry = 0;
  }
  remove() {
    this.state = 'none'; this.group.visible = false; this.coming = null; this.path = null; this.direct = false; this.camp = false;
    this.nav.state = 'idle'; this.dist = 1e9; this.los = false; this.vis = false; this.head = false; this.hidden = false; this.giveUp = false; this.speed = 0; this.vx = this.vz = 0; this.blind = this.hid = false; this.frame = null; this.kept = false; this.lit = 0;
  }

  // ------------------------------------------------------------------ the cell field
  // On a level of rock (rock.js) the cells are only as good as half a metre lets them be. Where it matters (what
  // can be seen, what a foot stands on) the rock's own faces decide, and the cells only inside the rooms.
  // The heights of the room that cell (gx, gz) is part of, on the floor y is on: [from, to], or null
  room3(gx, gz, y) {
    const r = this.chunks.rock, bi = Math.floor(gx / 48), bj = Math.floor(gz / 48), L = r.floorAt(y), k = this._room;
    if (!k || k[0] !== bi || k[1] !== bj || k[2] !== L || k[3] !== r) { const b = r.box(bi, bj, L); this._room = [bi, bj, L, r, b && [b[0] * 3, b[1] * 3]]; }
    return this._room[4];
  }
  // is there a face of the rock between a and b? (not judged: the last hand's breadth, where a foot stands)
  walled(ax, ay, az, bx, by, bz) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz);
    return d > 0.12 && !!raycast(this.chunks.rock, ax, ay, az, dx / d, dy / d, dz / d, d - 0.1);
  }
  // is (x, y, z) in open space? wet: count water as solid (what its feet see: they stand on it)
  open(x, y, z, wet = false) {
    if (this.chunks.rock) { const b = this.room3(Math.floor(x / CELL), Math.floor(z / CELL), y); if (!b || y < b[0] || y > b[1]) return this.chunks.rock.value(x, y, z) > 0; }
    const c = this.air.cell(Math.floor(x / CELL), Math.floor(z / CELL));
    if (!c) return false;
    const i = this.air.ci, L = pipesAt(this.air, c, Math.floor(x / CELL), Math.floor(z / CELL));
    if (L && within(L, x, y, z)) return false;
    if (y >= groundOf(c, i, x, z) && y <= c.C[i]) return !wet || (y >= c.wat[i] && !(c.bal && y < c.bal[i]));
    return openTo(c, i, y, y);
  }
  // is there water at (x, y, z)?
  wetAt(x, y, z) {
    const c = this.air.cell(Math.floor(x / CELL), Math.floor(z / CELL));
    if (!c) return false;
    const i = this.air.ci;
    return (c.wat[i] > c.F[i] && y >= c.F[i] - 0.05 && y < c.wat[i] + 0.06) || (!!c.bal && c.bal[i] > c.F[i] && y >= c.F[i] - 0.05 && y < c.bal[i] + 0.06);
  }
  // march from o along unit d until something solid (or water, if wet); fills this.hit with the
  // last open point and the face it stopped against
  ray(ox, oy, oz, dx, dy, dz, max, wet = false) {
    const st = 0.12, h = this.hit, hit = this.chunks.rock && raycast(this.chunks.rock, ox, oy, oz, dx, dy, dz, max);
    if (hit) max = Math.max(0, hit.t - 0.02);
    for (let t = st; t < max + st; t += st) {
      const tt = Math.min(t, max);
      if (this.open(ox + dx * tt, oy + dy * tt, oz + dz * tt, wet)) continue;
      let a = Math.max(0, tt - st), b = tt;
      for (let k = 0; k < 5; k++) { const m = (a + b) / 2; if (this.open(ox + dx * m, oy + dy * m, oz + dz * m, wet)) a = m; else b = m; }
      h.x = ox + dx * a; h.y = oy + dy * a; h.z = oz + dz * a; h.d = a;
      const ax = Math.floor(h.x / CELL), az = Math.floor(h.z / CELL), bx = Math.floor((ox + dx * b) / CELL), bz = Math.floor((oz + dz * b) / CELL);
      h.nx = 0; h.ny = 0; h.nz = 0;
      const X = ox + dx * b, Y = oy + dy * b, Z = oz + dz * b, c = this.air.cell(bx, bz), L = c && pipesAt(this.air, c, bx, bz), q = L && within(L, X, Y, Z);
      if (q) { h.nx = (X - q.x) / q.r; h.ny = (Y - q.y) / q.r; h.nz = (Z - q.z) / q.r; return true; }   // (a slide: it stands on them)
      if ((ax === bx && az === bz) || (wet && dy < 0 && this.wetAt(ox + dx * b, oy + dy * b, oz + dz * b))) h.ny = dy > 0 ? -1 : 1;   // (water is always a floor)
      else if (ax !== bx && (az === bz || Math.abs(dx) > Math.abs(dz))) h.nx = ax > bx ? 1 : -1;
      else h.nz = az > bz ? 1 : -1;
      return true;
    }
    if (hit) { h.x = ox + dx * max; h.y = oy + dy * max; h.z = oz + dz * max; h.d = max; [h.nx, h.ny, h.nz] = hit.f.n; return true; }
    return false;
  }
  // Every cell the line crosses in plan, with the heights it has across that cell, must be open
  // (a march in steps would slip through the corner of a wall). The cells at either end are not
  // judged: a foot stands against a wall, an eye can be close to one.
  clear(ax, ay, az, bx, by, bz) {
    if (this.chunks.rock && this.walled(ax, ay, az, bx, by, bz)) return false;
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    let gx = Math.floor(ax / CELL), gz = Math.floor(az / CELL);
    const ex = Math.floor(bx / CELL), ez = Math.floor(bz / CELL);
    const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const ux = Math.abs(dx) > 1e-9 ? CELL / Math.abs(dx) : Infinity, uz = Math.abs(dz) > 1e-9 ? CELL / Math.abs(dz) : Infinity;
    let tx = ux === Infinity ? Infinity : (dx > 0 ? (gx + 1) * CELL - ax : ax - gx * CELL) / Math.abs(dx);
    let tz = uz === Infinity ? Infinity : (dz > 0 ? (gz + 1) * CELL - az : az - gz * CELL) / Math.abs(dz);
    let t0 = 0, first = true;
    for (let guard = 0; guard < 4096; guard++) {
      const last = gx === ex && gz === ez, t1 = last ? 1 : Math.min(tx, tz, 1);
      const c = this.chunks.rock ? null : this.air.cell(gx, gz), L = c && pipesAt(this.air, c, gx, gz);
      if (L && crossed(L, ax, ay, az, bx, by, bz)) return false;   // (nobody sees through a slide)
      if (!first && !last) {
        const y0 = ay + dy * t0, y1 = ay + dy * t1;
        let lo = Math.min(y0, y1), hi = Math.max(y0, y1), rock = false;
        if (this.chunks.rock) { const b = this.room3(gx, gz, (lo + hi) / 2); rock = !b || hi <= b[0] || lo >= b[1]; if (!rock) { lo = Math.max(lo, b[0]); hi = Math.min(hi, b[1]); } }
        if (!rock) {
          const c = this.air.cell(gx, gz);
          if (!c || !(openTo(c, this.air.ci, lo, hi) || through(c, this.air.ci, lo, hi)) || c.shut?.[this.air.ci]) return false;   // (nor through the rubber a belt goes in by)
        }
      }
      if (last || t1 >= 1) return true;
      first = false;
      if (tx < tz) { gx += sx; t0 = tx; tx += ux; } else { gz += sz; t0 = tz; tz += uz; }
    }
    return true;
  }
  // is a point on the player's screen (margin: how far out to the edges, 1 = the frame) with
  // nothing in front of it?
  sees(cam, x, y, z, range, margin = 0.96) {
    if (this.blind) return false;   // (their eyes are under balls)
    const v = this._v.set(x, y, z).applyMatrix4(cam.matrixWorldInverse);
    if (v.z > -0.2 || -v.z > range) return false;
    v.applyMatrix4(cam.projectionMatrix);
    if (Math.abs(v.x) > margin || Math.abs(v.y) > margin) return false;
    const e = cam.position;
    if (this.clear(e.x, e.y, e.z, x, y, z)) return true;
    if (!this.wide) return false;
    const m = cam.matrixWorld.elements, w = this.wide;
    for (const [a, b] of SWAY) {
      if (this.clear(e.x + (m[0] * a + m[4] * b) * w, e.y + (m[1] * a + m[5] * b) * w, e.z + (m[2] * a + m[6] * b) * w, x, y, z)) return true;
    }
    return false;
  }
  // is any of it on screen: the body, or any part of any leg?
  visible(cam, range, margin = 0.96) { return this.bodyVisible(cam, range, margin) || this.legsVisible(cam, range, margin); }
  // its body (where its lights are: what counts as its head)
  bodyVisible(cam, range, margin = 0.96) {
    return this.sees(cam, this.x, this.by, this.z, range, margin) || this.sees(cam, this.x, this.by + 0.35, this.z, range, margin);
  }
  legsVisible(cam, range, margin = 0.96) {
    const r = range * 0.85;   // a leg is thin: it is lost in the fog a little sooner
    for (const L of this.legs) if (this.legVisible(cam, L, r, margin)) return true;
    return false;
  }
  legVisible(cam, L, r, margin) { return this.seesBone(cam, L.hip, L.knee, r, margin) || this.seesBone(cam, L.knee, L.hock, r, margin) || this.seesBone(cam, L.hock, L.tip, r, margin); }
  seesBone(cam, a, b, range, margin) {
    return this.sees(cam, b.x, b.y, b.z, range, margin) || this.sees(cam, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, range, margin);
  }
  // the height for its body at (x, z): y, but over water never lower than TUNE.dry above it
  keepDry(x, y, z) {
    const nav = this.nav;
    return nav.bandAt(x, y, z) && nav.wet ? Math.max(y, Math.min(nav.lo + TUNE.dry, nav.hi - 0.45)) : y;
  }
  // how close to the floor of the band nav.bandAt() last found its body may come
  pad() { return this.nav.wet ? TUNE.dry : 0.45; }
  // could the player see the body at (x, y, z) from the eye e (if they turned that way)?
  exposed(e, x, y, z, low = false) {
    for (const o of low ? LOW : PROBES) if (this.clear(e.x, e.y, e.z, x + o[0], y + o[1], z + o[2])) return true;
    return false;
  }

  // ------------------------------------------------------------------ where you are headed
  // every quarter second: where you look, plus where you are walking (if you are)
  track(dt, p) {
    this.wayT -= dt;
    if (this.wayT > 0) return;
    this.wayT = 0.25;
    let x = -Math.sin(p.yaw), z = -Math.cos(p.yaw);
    const v = Math.hypot(p.vx, p.vz);
    if (v > 0.8) { x += p.vx / v; z += p.vz / v; }
    const W = this.way, k = (this.wayN++ % (W.length / 2)) * 2;
    W[k] = x; W[k + 1] = z;
  }
  // the yaw of the way you have been going and looking (the last TUNE.heading seconds)
  heading(p) {
    const W = this.way;
    let x = 0, z = 0;
    for (let k = 0; k < W.length; k += 2) { x += W[k]; z += W[k + 1]; }
    return Math.hypot(x, z) > 0.5 ? Math.atan2(-x, -z) : p.yaw;
  }

  // Which way they are going: of the ways on ahead of them (how far they could walk, a step of a ninth of a turn apart), the one that
  // leads furthest and is nearest to where they are going and looking. Through a door, that is, and not at the wall beside it
  bearing(p, floor) {
    const way = this.heading(p);
    if (this.bound && this.time - this.bound.t < 0.5) return this.bound.a;
    let best = way, most = -1;
    for (let k = -4; k <= 4; k++) {
      const a = way + k * 0.23, V = this.walk({ x: p.x, y: floor, z: p.z }, a, TUNE.stroll[0]), s = (2 + Math.hypot(V.x - p.x, V.z - p.z)) * Math.cos(k * 0.23);
      if (s > most) { most = s; best = a; }
    }
    this.bound = { a: best, t: this.time };
    return best;
  }
  // what is in the picture now: every step or small turn of the camera is another view, and each is remembered until TUNE.recall after it was left
  remember(cam) {
    const V = this.views, e = cam.position, m = cam.matrixWorld.elements, yaw = Math.atan2(m[8], m[10]), pitch = Math.asin(clamp(-m[9], -1, 1)), v = V[V.length - 1];
    if (v && Math.hypot(e.x - v.x, e.y - v.y, e.z - v.z) < 0.6 && Math.abs(wrap(yaw - v.yaw)) < 0.14 && Math.abs(pitch - v.pitch) < 0.2) v.t = this.time;
    else V.push({ x: e.x, y: e.y, z: e.z, yaw, pitch, t: this.time });
    while (V.length > 240 || this.time - V[0].t > TUNE.recall) V.shift();
  }
  // have they had a body at (x, y, z), or the floor under it, in the picture lately? (a hand's breadth round the frame counts as in it)
  shown(x, y, z) {
    for (let k = this.views.length - 1; k >= 0; k--) {
      const v = this.views[k], dx = x - v.x, dz = z - v.z, d = Math.hypot(dx, dz), edge = 1.2 / Math.max(1, d);
      if (d > 75 || Math.abs(wrap(Math.atan2(-dx, -dz) - v.yaw)) > 0.72 + edge || Math.abs(Math.atan2(y - v.y, d) - v.pitch) > 0.66 + edge) continue;
      if (this.clear(v.x, v.y, v.z, x, y, z) || this.clear(v.x, v.y, v.z, x, y - 0.8, z)) return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ the places it might be in
  // the baked light (0..1) at (x, y, z), as a part of what is bright enough
  light(x, y, z) {
    const c = this.air.cell(Math.floor(x / CELL), Math.floor(z / CELL));
    if (!c) return 0;
    const i = this.air.ci, k = storeyAt(c, i, y, 0.4), lit = (k > 0 ? c.decks[k - 1] : c).lit;
    return lit ? Math.min(1, lit[i] / 255 / TUNE.bright) : 1;   // (without a baker, in the tests, it is light everywhere)
  }
  // from P (x, y: the floor there, z) up to `far` metres along yaw `a`, as far as somebody could walk without a wall, a drop or a wall of glass
  walk(P, a, far) {
    const nav = this.nav, dx = -Math.sin(a), dz = -Math.cos(a), out = { ...P };
    for (let t = 0.5; t <= far; t += 0.5) {
      const x = P.x + dx * t, z = P.z + dz * t;
      if (!nav.bandAt(x, out.y + 1, z) || Math.abs(nav.lo - out.y) > 0.55 || nav.hi - nav.lo < 1.8) break;
      out.x = x; out.z = z; out.y = nav.lo;
    }
    return out;
  }
  // One try at finding one: from here a little way on, perhaps round a corner; from there the way somebody would look, as far
  // as there is air; and there it stands, out of sight from where they are now. All in straight lines, so that it costs next
  // to nothing, and so that there is a way for it to fly to them (it is that same way back).
  seek(p, cam) {
    const nav = this.nav, e = cam.position;
    if (!nav.bandAt(p.x, e.y, p.z)) return;
    const way = this.bearing(p, nav.lo), some = (w) => (Math.random() < 0.7 ? way + rnd(-w, w) : rnd(-Math.PI, Math.PI));
    if (!nav.bandAt(p.x, e.y, p.z)) return;
    let V = { x: p.x, y: nav.lo, z: p.z }, a = some(0.5);
    V = this.walk(V, a, rnd(0, TUNE.stroll[0]));
    if (Math.random() < 0.6) V = this.walk(V, a + rnd(-1.6, 1.6), rnd(0, TUNE.stroll[1]));
    const [near, far] = TUNE.lurk, vy = V.y + 1.6;
    let q = null;
    for (let k = 0; k < 4 && !q; k++) {
      a = some(1.2);
      // (nothing far enough either way: there are walls on both sides, then, and what there is to see is down along them)
      if (k > 1) a = Math.round(a / (Math.PI / 2)) * Math.PI / 2;
      const dx = -Math.sin(a), dz = -Math.cos(a), up = Math.random() < 0.3 ? rnd(-0.15, 0.15) : 0;
      let end = 0.5;
      while (end < far + 16 && this.open(V.x + dx * end, vy + up * end, V.z + dz * end)) end += 0.5;
      if (end < near + 1) continue;
      // (against the wall at the end as often as anywhere before it: that is where there is something bright behind it)
      const t = rnd(near, Math.min(far, end - 0.8)), T = Math.random() < 0.5 ? t : Math.max(t, Math.min(far, end - rnd(1, 5)));
      q = { x: V.x + dx * T, z: V.z + dz * T, y: vy + up * T, nook: 0 };
      if (Math.random() < TUNE.nook[0]) this.tuck(q, dx, dz, V, vy);
    }
    if (!q) return;
    if (Math.random() < TUNE.nest) {
      const [x, z] = this.inside(q.x, q.z, true);
      if (Math.hypot(x - V.x, z - V.z) > near && this.clear(V.x, vy, V.z, x, q.y, z)) { q.x = x; q.z = z; }
    }
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < near + 0.5 || d > far || !nav.bandAt(q.x, q.y, q.z) || nav.hi - nav.lo < GAP + 0.3) return;
    q.lo = nav.lo; q.hi = nav.hi; q.low = this.pen(q.x, q.lo, q.z);
    q.y = this.keepDry(q.x, q.low ? q.lo + TUNE.crouch[0] : hover(q.lo, q.hi), q.z);
    // (not in a room on another floor of the sports centre)
    if (this.chunks.rock) { const r = this.chunks.rock, b = this.room3(Math.floor(q.x / CELL), Math.floor(q.z / CELL), q.y); if (b && q.y > b[0] && q.y < b[1] && r.floorAt(q.y) !== r.floorAt(p.y + 0.9)) return; }
    // (what is behind it from there: the wall, or whatever there is in the next so many metres)
    { const l = Math.hypot(q.x - V.x, q.z - V.z), dx = (q.x - V.x) / l, dz = (q.z - V.z) / l; let b = 0.5; while (b < 14 && this.open(q.x + dx * (b + 0.7), q.y, q.z + dz * (b + 0.7))) b += 0.5; q.lit = 0.4 * this.light(q.x, q.y, q.z) + 0.6 * this.light(q.x + dx * b, q.y, q.z + dz * b); }
    if (q.lit < 0.6 * (1 - this.hungry / TUNE.hunger)) return;
    q.score = 1.6 * q.lit + 0.2 * q.nook + 0.45 * Math.cos(Math.atan2(-(q.x - p.x), -(q.z - p.z)) - way) - 0.015 * Math.hypot(V.x - p.x, V.z - p.z);
    // well apart from the others, and better than the worst of them
    const P = this.posts;
    let out = -1, worst = P.length < TUNE.posts ? -1e9 : q.score - 0.1;
    if (P.length >= TUNE.posts) { for (let k = 0; k < P.length; k++) if (P[k].score < worst) { worst = P[k].score; out = k; } if (out < 0) return; }
    for (let k = 0; k < P.length; k++) if (k !== out && Math.hypot(P[k].x - q.x, P[k].z - q.z) < 9) return;
    if (!this.clear(V.x, vy, V.z, q.x, q.y, q.z) || !nav.flyLine(V.x, V.y + 1.2, V.z, q.x, q.y, q.z, GAP / 2)) return;
    if (this.sees(cam, q.x, q.y, q.z, 70, 1.3) || this.shown(q.x, q.y, q.z)) return;   // (they would have seen it already)
    q.age = 0; q.miss = 0; q.from = V;
    if (out >= 0) P[out] = q; else P.push(q);
  }
  // from the middle of a room into its corner: along the wall it would be seen against, and up to it (q.nook: how many walls it has at its side)
  tuck(q, dx, dz, V, vy) {
    const [, gap, far] = TUNE.nook, side = Math.random() < 0.5 ? 1 : -1;
    for (const [ux, uz] of [[-dz * side, dx * side], [dx, dz]]) {
      let d = 0;
      while (d < far && this.open(q.x + ux * (d + 0.5), q.y, q.z + uz * (d + 0.5))) d += 0.5;
      if (d >= far) continue;
      const x = q.x + ux * Math.max(0, d - gap), z = q.z + uz * Math.max(0, d - gap);
      if (this.clear(V.x, vy, V.z, x, q.y, z)) { q.x = x; q.z = z; q.nook++; }
    }
  }
  // the length of a route (m)
  long(P) {
    let l = 0;
    for (let k = 1; k < P.length; k++) l += Math.hypot(P[k].x - P[k - 1].x, alt(P[k]) - alt(P[k - 1]), P[k].z - P[k - 1].z);
    return l;
  }
  // could they see it at q in a moment? It is in the picture or not far from it (or they are turning that way), and there is
  // a clear line to it from here, or from where they are about to be
  soon(q, p, cam) {
    const e = cam.position, off = Math.abs(wrap(Math.atan2(-(q.x - e.x), -(q.z - e.z)) - this.camYaw));
    if (off > 0.58 + 5 / Math.hypot(q.x - e.x, q.z - e.z) + Math.max(TUNE.turning[0], this.spin * TUNE.turning[1])) return false;
    const u = (q.z - e.z), v = -(q.x - e.x), l = Math.hypot(u, v) || 1;
    for (const t of [0, ...TUNE.lead]) {
      const x = e.x + p.vx * t, z = e.z + p.vz * t;
      if (t && !this.clear(e.x, e.y, e.z, x, e.y, z)) break;
      for (const s of t ? [0, 1.6, -1.6] : [0, 0.8, -0.8]) if (this.clear(x, e.y, z, q.x + u / l * s, q.y, q.z + v / l * s)) return true;
    }
    return false;
  }
  // every frame that nobody has seen it: look for places, let go of those that are no good any more, and be in one in time.
  // (come: whether it may be anywhere at all just now, and not only be thought of)
  wait(dt, p, cam, come) {
    const P = this.posts;
    this.hungry += dt;
    if (this.coming) { if (come) this.arrive(dt, p, cam); else this.coming = null; if (this.state !== 'none') return; }
    if (come && this.state === 'none' && (P.length < TUNE.posts || (this.seekT -= dt) < 0)) { this.seekT = 0.12; this.seek(p, cam); }
    // (that it can fly from there to them, and not a long way round, is made sure of a little at a time, one place after the other)
    const nav = this.nav, asked = this.asked;
    if (asked && P.includes(asked) && nav.state !== 'idle') {
      const s = nav.step(600);
      if (s !== 'busy') { nav.state = 'idle'; if (s === 'done' && this.long(nav.path) < 1.5 * Math.hypot(asked.x - p.x, asked.z - p.z) + 8) asked.way = true; else P.splice(P.indexOf(asked), 1); this.asked = null; }
    } else {
      const q = this.asked = P.find((q) => !q.way);
      if (q) { nav.recentre((p.x + q.x) / 2, (p.z + q.z) / 2); if (nav.begin(q.x, q.y, q.z, p.x, p.y + 1.4, p.z) !== 'busy') { nav.state = 'idle'; P.splice(P.indexOf(q), 1); } }
    }
    for (let n = 0; n < 2 && P.length; n++) {
      const k = this.next = (this.next + 1) % P.length, q = P[k], d = Math.hypot(q.x - p.x, q.z - p.z);
      q.age += dt * P.length / 2;
      // (in the picture, and not there: so it never was)
      if (d < TUNE.lurk[0] || d > TUNE.lurk[1] + 12 || q.age > TUNE.stale || this.sees(cam, q.x, q.y, q.z, 70, 1.06)) { P.splice(k, 1); continue; }
      if (!come || !q.way || (this.state === 'stalk' && !this.idle) || this.coming || !this.soon(q, p, cam)) continue;
      if (this.shown(q.x, q.y, q.z)) { P.splice(k, 1); continue; }
      if (this.state === 'stalk') { this.vanish([0, 0]); P.push(this.post); }
      this.place(q, p);
      this.coming = { q, k: 0 };
      return;
    }
  }
  // it is getting there, a leg or two a frame: they are most of the work there is in it. If any of it would be seen, not there
  arrive(dt, p, cam) {
    const c = this.coming, q = c.q, P = this.posts, no = () => { this.coming = null; if (++q.miss > 3 && P.includes(q)) P.splice(P.indexOf(q), 1); };
    if (!P.includes(q)) { this.coming = null; return; }
    if (this.sees(cam, q.x, q.y, q.z, 70, 1.06)) return no();
    for (let n = dt > 0.025 ? 2 : 1; n > 0 && c.k < NLEG; n--) if (!this.footing(this.legs[c.k++], cam)) return no();
    if (c.k < NLEG) return;
    this.wide = WIDE;
    const seen = this.bodyVisible(cam, 70, 1.2);
    this.wide = 0;
    if (seen || this.legsVisible(cam, 80, 1.1)) return no();
    this.coming = null; P.splice(P.indexOf(q), 1);
    this.post = q; this.state = 'stalk'; this.group.visible = true;
  }
  // where rooms are nested in rooms the ceiling comes down with every one of them: the lowest about here is the innermost,
  // and in there it hardly fits, and its legs come out through the doors
  inside(x, z, wanted) {
    const at = (x, z) => { const c = this.air.cell(Math.floor(x / CELL), Math.floor(z / CELL)); return c && c.zone?.arch === 'nested' && c.C[this.air.ci] - c.F[this.air.ci]; };
    let best = wanted && at(x, z), bx = x, bz = z;
    if (best) for (let k = 0; k < 60; k++) {
      const a = rnd(0, 7), r = rnd(0, 12), h = at(x + Math.sin(a) * r, z + Math.cos(a) * r);
      if (h > 1.6 && h < best - 0.01) { best = h; bx = x + Math.sin(a) * r; bz = z + Math.cos(a) * r; }
    }
    return [bx, bz];
  }
  // is (x, z), on the floor at lo, a place among walls that something lying down can hide behind and somebody standing can see over?
  pen(x, lo, z) {
    let n = 0;
    for (let k = 0; k < 12; k++) for (let d = 0.5, s = Math.sin(k * Math.PI / 6), c = Math.cos(k * Math.PI / 6); d < TUNE.crouch[2]; d += 0.4) {
      if (this.open(x + s * d, lo + 0.6, z + c * d)) continue;
      if (this.open(x + s * d, lo + 1.5, z + c * d) && this.open(x + s * d, lo + 2, z + c * d)) n++;
      break;
    }
    return n >= TUNE.crouch[1];
  }
  // there it is; its legs are for `footing`
  place(c, p) {
    this.low = !!c.low;
    this.x = c.x; this.z = c.z; this.by = c.y; this.fy = c.lo; this.room = c.hi - c.lo;
    this.yaw = Math.atan2(-(p.x - c.x), -(p.z - c.z));
    this.vx = this.vz = 0; this.speed = 0;
    this.path = null; this.pi = 0; this.direct = false;
    this.seenT = 0; this.idle = 0; this.idleT = 0; this.kept = false; this.lit = 0; this.planT = 0; this.losT = 0; this.tickT = 0; this.stuckT = 0;
    this.hidden = false;
    this.hips();
    for (const S of this.strands) for (let k = 0; k < 3; k++) { S.p[k].set(this.x + S.lx, this.by + S.ly - k * S.seg, this.z + S.lz); S.q[k].copy(S.p[k]); }
  }
  // one leg finds something to stand on, where it cannot be seen from here, if there is a way. False if it can
  footing(L, cam) {
    if (!this.findFoot(L, this.x, this.by, this.z, cam) && !this.findFoot(L, this.x, this.by, this.z, null)) L.b.set(L.hip.x, this.fy + 0.02, L.hip.z);
    L.foot.copy(L.b); L.n.copy(L.nb); L.t = 1;
    this.solve(L, 1);
    if (!cam) return true;
    this.wide = WIDE;
    const seen = this.legVisible(cam, L, 70, 1.2);
    this.wide = 0;
    return !seen;
  }
  // debug / test hook: put it `dist` metres in front of (or behind) the player, if there is a place for it
  summon(env, dist = 14, behind = false) {
    const p = env.player, nav = this.nav;
    nav.recentre(p.x, p.z);
    const s = behind ? -1 : 1;
    const id = nav.nodeAt(p.x - Math.sin(p.yaw) * dist * s, p.y + 1.6, p.z - Math.cos(p.yaw) * dist * s, 6, 4);
    if (id < 0) return false;
    const lo = nav.stand[id], hi = nav.head[id], x = nav.wx(id), z = nav.wz(id);
    const low = this.pen(x, lo, z);
    this.place({ x, y: this.keepDry(x, low ? lo + TUNE.crouch[0] : hover(lo, hi), z), z, lo, hi, low }, p);
    for (const L of this.legs) this.footing(L, null);
    this.group.visible = true; this.coming = null;
    this.state = 'stalk'; this.kept = true; this.posts.length = 0;   // (and there it stays)
    return true;
  }

  // ------------------------------------------------------------------ per frame
  update(dt, env) {
    this.events.length = 0;
    this.time += dt;
    const p = env.player, cam = (this.cam = env.camera);
    this.track(dt, p); this.remember(cam);
    const chase = this.state === 'chase' || this.state === 'catch';
    this.panic += ((chase ? 1 : 0) - this.panic) * Math.min(1, dt * (chase ? 5 : 0.4));
    if (this.panic < 0.004) this.panic = 0;
    // the darkness comes in slowly (it never pops up in view) and lifts slowly after it has gone
    // (nobody has seen it: it stands there in whatever light there is)
    const aw = chase ? 1 : this.staring ? 0.6 : 0;
    this.aura += (aw - this.aura) * Math.min(1, dt * (aw > this.aura ? 0.7 : 0.6));
    if (this.aura < 0.003) this.aura = 0;
    const m = cam.matrixWorld.elements;
    this.camYaw = Math.atan2(m[8], m[10]);
    this.spin += (Math.abs(wrap(p.yaw - this.lastYaw)) / dt - this.spin) * Math.min(1, dt * 12); this.lastYaw = p.yaw;
    this.blind = p.pit.under;
    const range = Math.min(55, 1.1 / env.fogDen);
    if (this.state === 'none' || (this.state === 'stalk' && !this.kept)) {
      if (this.state === 'none') this.threat += (0 - this.threat) * Math.min(1, dt * 0.5);
      // not beside the way out, nor while something else is happening
      if (!this.enabled || env.quiet || env.noSpawn) { this.posts.length = 0; if (this.state === 'none' || !this.vis) { if (this.active) this.vanish([0, 0]); this.cool -= this.enabled && !env.quiet ? dt : 0; return; } }
      else if (this.state === 'none' && (this.cool -= dt) > 0) return;
      else this.wait(dt, p, cam, !p.climber.on && !p.getup.on && !p.pit.under && !p.swimming && !p.ride.on && !p.slide.on);   // (nor while you hang on a wall, swim, lie under balls or are being carried)
      if (this.state === 'none') return;
    }
    const dx = p.x - this.x, dz = p.z - this.z, dist = Math.hypot(dx, dz);
    this.dist = dist;
    this.losT -= dt;
    if (this.losT <= 0) {
      this.losT = 0.07;
      this.head = this.bodyVisible(cam, range);
      this.vis = this.head || this.legsVisible(cam, range);
      this.los = this.clear(cam.position.x, cam.position.y, cam.position.z, this.x, this.by, this.z);
      if (this.giveUp) this.hidden = !this.vis && !this.visible(cam, range, 1.12);
    }
    this.nav.keep(this.x, this.z);
    // (in the gym up and down is as far as across)
    const away = this.chunks.rock ? Math.hypot(dist, this.by - (p.y + 1.3)) : dist;
    let sp = 0;

    if (this.state === 'stalk') {
      this.seenT = this.vis ? this.seenT + dt : Math.max(0, this.seenT - dt * 0.5);
      if (this.seenT > TUNE.notice) this.spot();
      else if (env.quiet) return this.vanish([0, 0]);
      else if (!this.kept && !this.vis) {
        // it must not be found from close by (it was never here); and if you went another way, it is only a place again
        if (dist < TUNE.lurk[0]) return this.vanish([0, 0]);
        if ((this.idleT -= dt) < 0) { this.idleT = 0.15; this.idle = this.soon(this.post, p, cam) ? 0 : this.idle + 0.15; }
        if (this.idle > 1.2) { this.vanish([0, 0]); this.posts.push(this.post); return; }
      }
    }
    if (this.state === 'spot' && env.quiet) return this.vanish([0, 0]);
    if (this.state === 'chase') {
      // a diver: eyes under the water, out of its reach. It comes over the water above them and
      // waits there, following wherever they swim; meanwhile it does not tire, lose them or give up
      const sub = p.swimming ? p.waterLevel - p.eyeY() : -1;   // how far your eyes are under the surface
      if (sub > 0) { if (!this.camp) this.startCamp(); this.campT = TUNE.campHold; }
      else if (this.camp && (this.campT -= dt) <= 0) this.camp = false;
      if (this.camp) {
        this.tx = p.x; this.ty = p.waterLevel + TUNE.campY; this.tz = p.z;
        this.lostT = 0; this.stuckT = 0;
      } else {
        this.chaseT += dt;
        // under balls and still: it does not know where they are any more
        const hid = p.pit.still > TUNE.hush;
        if (hid && !this.hid) { this.sniffT = TUNE.sniff[0] + Math.random() * TUNE.sniff[1]; this.sx = p.x; this.sz = p.z; }
        this.hid = hid;
        if (hid) { this.sniffT -= Math.hypot(this.tx - this.x, this.tz - this.z) < 6 ? dt : dt * 0.3; this.tx = this.sx + 1.3 * Math.cos(this.time * 0.8); this.tz = this.sz + 1.3 * Math.sin(this.time * 1.1); this.ty = p.pit.level + TUNE.sniff[2]; this.stuckT = 0; }
        else if (p.grounded) { this.tx = p.x; this.ty = p.y + 1.4; this.tz = p.z; }
        this.lostT = this.los ? 0 : this.lostT + dt;
      }
      // close enough to come straight at you?
      this.direct = !this.hid && dist < 16 && this.nav.flyLine(this.x, this.by, this.z, p.x, this.chestY(p), p.z);
      if (!this.direct) this.route(dt, this.tx, this.ty, this.tz, 0.3);
      sp = TUNE.chaseSpeed;
      if (!this.camp) {
        if (this.chaseT > TUNE.tireAfter) sp -= Math.min(TUNE.tireMax, (this.chaseT - TUNE.tireAfter) * TUNE.tireRate);
        if (this.boost > 0) {
          if (this.vis && dist > TUNE.boostStop) { sp = TUNE.boostSpeed; this.boost -= dt; }
          else if (this.chaseT > TUNE.rear + 0.3) this.boost = 0;   // you looked away: that was the lunge
        }
        // seen from far off: it comes fast until it is close, then it is slower than you again
        if (this.closing && (dist < TUNE.approach[0] || this.chaseT > TUNE.approach[2])) { this.closing = false; this.lostT = 0; }
        if (this.closing) sp = Math.max(sp, TUNE.approach[1]);
        if (this.chaseT < TUNE.rear) sp = 0;
        const c = this.air.cell(Math.floor(this.x / CELL), Math.floor(this.z / CELL)), ci = this.air.ci;
        // it flies over water, but its feet wade (or swim) as yours do: water slows it as it slows
        // you (but not when there is someone under it: then it keeps up)
        if (c && c.wat[ci] > c.F[ci] && this.by < c.C[ci]) sp *= wade(c.wat[ci] - c.F[ci]);
        if (c && c.bal && c.bal[ci] > c.F[ci] && this.by < c.C[ci]) sp *= Math.max(0.55, ballPace(c.bal[ci] - c.F[ci]));
        // in a low, narrow place it has to fold itself through, and it is slower there
        if (this.room < TUNE.cramped[0] && !this.nav.bandAt(this.x, this.by, this.z, TUNE.cramped[1])) sp *= TUNE.cramped[2];
      }
      if (this.turn > 0 && !this.camp) { this.turn -= dt; sp *= TUNE.corner[1]; }
      if (this.climb > 0) { this.climb -= dt; sp *= TUNE.climb[0]; }
      // someone on a wall goes up slower than anyone walks, and in this place there is a wall on every
      // way out: it must not eat up on each of them what they gained on the flat. A head start is still
      // a head start up there (and hanging still is no way out)
      // (it is as long about it afterwards as they were up there, three times over: touching a wall is not climbing it)
      this.wallT = p.climber.on || p.getup.on ? Math.min(TUNE.wall[3], Math.max(.1, this.wallT) + 3 * dt) : Math.max(0, this.wallT - dt);
      // (nor go down a hole on top of them: it gathers itself at the edge of it first)
      if (p.grounded || p.swimming || p.climber.on || p.slide.on) {
        if (p.grounded && this.fell - p.y > TUNE.drop[0]) this.wallT = Math.max(this.wallT, Math.min(TUNE.drop[2], (this.fell - p.y) * TUNE.drop[1]));
        this.fell = p.y;
      } else this.fell = Math.max(this.fell, p.y);
      if (this.wallT > 0 && !this.camp) {
        const k = clamp((Math.hypot(dist, this.by - (p.y + 1.3)) - TUNE.wall[0]) / (TUNE.wall[1] - TUNE.wall[0]), 0, 1);
        sp = Math.min(sp, TUNE.wall[2] + (sp - TUNE.wall[2]) * k);
      }
      if (p.pit.depth > 0.5 && !this.camp) {
        const k = clamp((dist - TUNE.balls[0]) / (TUNE.balls[1] - TUNE.balls[0]), 0, 1);
        sp = Math.min(sp, TUNE.balls[2] + (sp - TUNE.balls[2]) * k);
      }
      // A belt that carries them towards it does it no good: it is that much slower itself, so that running against one is as
      // good as running (and one that carries them away is theirs: it goes by air)
      if (p.ride.under && dist > .5) sp += Math.min(0, (p.ride.vx * dx + p.ride.vz * dz) / dist);
      if (this.hid) sp = Math.min(sp, 2.2);   // (feeling its way)
      this.giveUp = !this.camp && ((this.hid && this.sniffT <= 0) || this.stuckT > 4 || (!this.closing && (away > this.loseAt || (this.lostT > TUNE.loseSight[0] && away > TUNE.loseSight[1]) || (this.chaseT > TUNE.loseTime[0] && away > TUNE.loseTime[1]))));
      // in reach: close across, near your chest in height, nothing between, and your head out of the water
      if (!this.hid && !p.slide.on && !p.ride.hidden && sub < TUNE.safe && dist < TUNE.catchDist && Math.abs(this.by - (p.y + 1.3)) < TUNE.catchHigh && this.clear(cam.position.x, cam.position.y, cam.position.z, this.x, this.by, this.z)) {
        this.state = 'catch'; this.events.push({ type: 'catch' });
      } else if (env.quiet) {
        return this.gone();
      } else if (this.giveUp && this.hidden) {
        // it only goes while nothing of it is on screen, and then it is simply not there any more
        if (!this.visible(cam, range, 1.12)) return this.gone();
        this.hidden = false;
      }
    }
    this.threat += ((this.state === 'chase' ? Math.max(0, Math.min(1, 1 - (dist - 2) / 26)) : 0) - this.threat) * Math.min(1, dt * 3);

    if (this.state === 'spot') { if (this.stare(dt, p, cam, range)) this.startChase(true); }
    else if (this.state !== 'stalk') this.advance(dt, sp, p);
    if (this.state === 'chase') this.stuckT = this.moved ? 0 : this.stuckT + dt;
    this.animate(dt, p);
  }

  // It has been seen, and so it was here and nowhere else. A moment, whether you look away or not, and then it comes
  spot() {
    this.posts.length = 0; this.hungry = 0; this.auraPos.set(this.x, this.by, this.z);
    this.state = 'spot'; this.spotT = 0; this.gaze = 0; this.headFirst = this.head;
    this.rise = this.low; this.low = false;
    this.frame = null; this.frameT = 0; this.frameLeft = TUNE.centre[1]; this.pace = 0; this.mark = 0; this.alt = null; this.markYaw = this.camYaw; this.from = Math.min(this.dist, TUNE.keep);
    this.nav.state = 'idle';
    this.events.push({ type: 'wake', x: this.x, z: this.z });
  }
  // Meanwhile it goes to the middle of the picture: straight across, up or down, or round whatever is in the way; facing you.
  // True when it has waited long enough
  stare(dt, p, cam, range) {
    const off = this.offMiddle(cam), [far, near] = TUNE.stare, [mid, edge] = TUNE.middle;
    const look = this.head ? clamp((edge - off) / (edge - mid), 0, 1) ** 2 : 0;
    this.spotT += dt; this.gaze += dt * (1 / far + (1 / near - 1 / far) * look);
    if (this.gaze >= 1 || this.spotT >= far) return true;
    if (Math.abs(wrap(this.camYaw - this.markYaw)) > 0.12) { this.markYaw = this.camYaw; this.mark = 0; this.alt = null; if (this.nav.state === 'busy') this.nav.state = 'idle'; }   // (they have turned: somewhere else, then)
    if (off > mid * 0.9 || this.rise || !this.head) this.aim(p, cam, range); else if (off < mid * 0.7) this.frame = null;   // (it is there)
    let wx = 0, wz = 0;
    const W = this.frame;
    if (W) {
      // it gathers itself, hurries, and stops dead
      let len = 0, x = this.x, y = this.by, z = this.z;
      for (const g of W) { len += Math.hypot(g.x - x, g.y - y, g.z - z); x = g.x; y = g.y; z = g.z; }
      const want = Math.min(TUNE.centre[0], Math.max(5, len / Math.max(0.3, far * 0.7 - this.spotT)), 2 + len * 7);
      this.pace += clamp(want - this.pace, -90 * dt, 45 * dt);
      let left = Math.min(this.pace * dt, this.frameLeft);
      while (W.length && left > 1e-4) {
        const g = W[0], dx = g.x - this.x, dy = g.y - this.by, dz = g.z - this.z, d = Math.hypot(dx, dy, dz), st = Math.min(d, left);
        if (d > 1e-4) { this.x += (dx / d) * st; this.by += (dy / d) * st; this.z += (dz / d) * st; wx += (dx / d) * (st / dt); wz += (dz / d) * (st / dt); }
        left -= st; this.frameLeft -= st;
        if (d - st < 1e-3) W.shift();
      }
      if (!W.length || this.frameLeft <= 0.05) this.frame = null;
      if (this.nav.bandAt(this.x, this.by, this.z)) { this.fy = this.nav.lo; this.room = this.nav.hi - this.nav.lo; }
    } else this.pace = 0;
    const k = Math.min(1, dt * 14);
    this.vx += (wx - this.vx) * k; this.vz += (wz - this.vz) * k;
    this.speed = Math.hypot(this.vx, this.vz);
    this.yaw += wrap(Math.atan2(-(p.x - this.x), -(p.z - this.z)) - this.yaw) * Math.min(1, dt * 6);
    return false;
  }
  // how far its body is from the middle of the picture: 0, to 1 at the edge of it, across or up and down, whichever is more
  offMiddle(cam) {
    const v = this._v.set(this.x, this.by, this.z).applyMatrix4(cam.matrixWorldInverse);
    if (v.z > -0.2) return 9;
    v.applyMatrix4(cam.projectionMatrix);
    return Math.max(Math.abs(v.x), Math.abs(v.y));
  }
  // where to: a few of MARKS a frame, the middle part of the picture first. The first it can fly straight to; or, if there was a
  // much better one before that, the way round to that
  aim(p, cam, range) {
    const nav = this.nav, e = cam.position, way = Math.atan2(-(this.x - e.x), -(this.z - e.z)), m = cam.matrixWorld.elements;
    if (nav.state === 'busy') {
      if (nav.step(2500) !== 'done') return;
      nav.state = 'idle';
      const W = this.smooth(nav.path, p);
      if (W) this.frame = W;
      return;
    }
    const off = wrap(way - this.camYaw), rise = -m[9] / Math.max(0.3, Math.hypot(m[8], m[10]));
    // (somebody coming towards it is given that much more room)
    const R0 = Math.hypot(this.x - p.x, this.z - p.z), least = Math.min(R0, this.from + 0.8 * Math.max(0, -p.vx * Math.sin(this.camYaw) - p.vz * Math.cos(this.camYaw))) - 0.5;
    if (Math.abs(off) > 1.3) return;   // (they have turned their back on it: it does not run round them)
    // (as much of the way across as brings it into that part of the picture)
    const enough = Math.min(1, Math.atan(TUNE.middle[0] / cam.projectionMatrix.elements[0]) / Math.max(1e-3, Math.abs(off)));
    for (let n = 0; n < 8 && this.mark < MARKS.length; n++) {
      const [k, r] = MARKS[this.mark++], f = enough + k * (k < 0 ? enough : 1 - enough), R = R0 + r, a = this.camYaw + off * f;
      if (R < least || R > TUNE.lurk[1] + 5) continue;
      const x = e.x - Math.sin(a) * R, z = e.z - Math.cos(a) * R;
      if (this.nearest(this.x, this.z, x, z, p) < least) continue;
      if (!nav.bandAt(x, clamp(e.y + rise * R, this.by - 5, this.by + 5), z) || nav.hi - nav.lo < 1.2) continue;
      const lo = nav.lo + this.pad(), y = clamp(e.y + rise * R, Math.max(lo, Math.min(hover(nav.lo, nav.hi), nav.lo + 1.3)), Math.max(lo, Math.min(nav.hi - 0.6, nav.lo + 6)));
      if (Math.hypot(x - this.x, y - this.by, z - this.z) > this.frameLeft || !this.sees(cam, x, y, z, range, 0.9)) continue;
      if (this.head && k > 0 && Math.abs(off) * (1 - f) < 0.07) continue;   // (no better than where it is)
      // all of its body, and some of its legs: not half behind the corner that is in the way
      const u = 1.7 * Math.cos(a), v = -1.7 * Math.sin(a);
      if (!this.clear(e.x, e.y, e.z, x + u, y, z + v) || !this.clear(e.x, e.y, e.z, x - u, y, z - v)) continue;
      if (!nav.flyLine(this.x, this.by, this.z, x, y, z)) { this.alt ||= { x, y, z, k: Math.max(0, k) }; continue; }
      this.mark = MARKS.length; this.rise = false;
      if (this.alt && k > this.alt.k) break;
      this.frame = [{ x, y, z }]; this.alt = null;
      return;
    }
    if (this.mark < MARKS.length) return;
    if (this.alt) { const g = this.alt; this.alt = null; if (nav.begin(this.x, this.by, this.z, g.x, g.y, g.z) !== 'busy') nav.state = 'idle'; } else if (!this.head && !this.frame && (this.frameT -= 1) <= 0) { this.frameT = 8; this.frame = this.findFrame(p, cam, range); }
  }
  // how near the straight way from a to b goes to them, or to where they are going to be in a moment
  nearest(ax, az, bx, bz, p) {
    const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1, to = (x, z) => { const t = clamp(((x - ax) * dx + (z - az) * dz) / l, 0, 1); return Math.hypot(ax + dx * t - x, az + dz * t - z); };
    return Math.min(to(p.x, p.z), to(p.x + p.vx * 0.6, p.z + p.vz * 0.6) + 0.5);
  }
  // a route (nav.js) as few straight flights, or null if it cannot be flown so, or comes too near them
  smooth(P, p) {
    const out = [];
    let x = this.x, y = this.by, z = this.z;
    for (let i = 0; i < P.length - 1;) {
      let j = -1;
      for (const k of [30, 18, 11, 7, 4, 2, 1]) { const q = P[Math.min(P.length - 1, i + k)]; if (this.nav.flyLine(x, y, z, q.x, alt(q), q.z)) { j = Math.min(P.length - 1, i + k); break; } }
      if (j < 0 || this.nearest(x, z, P[j].x, P[j].z, p) < this.from - 0.5) return null;
      i = j; x = P[j].x; y = alt(P[j]); z = P[j].z; out.push({ x, y, z });
    }
    return out.length ? out : null;
  }
  // Only a leg of it is to be seen, and there is no way to the middle: a breadth-first search through the air around it (0.5 m
  // steps, at most 6.5 m of travel, every step a straight flight), trying a few heights at each place; returns the
  // waypoints to the nearest place its body can be seen from, or null
  findFrame(p, cam, range) {
    const nav = this.nav, S = 0.5, max = Math.min(6.5, this.frameLeft);
    const start = { ix: 0, iz: 0, x: this.x, y: this.by, z: this.z, d: 0, prev: null };
    const Q = [start], seen = new Set(['0,0']);
    let best = null;
    for (let qi = 0; qi < Q.length; qi++) {
      const n = Q[qi];
      if (best && n.d >= best.d) continue;
      if (Math.hypot(n.x - p.x, n.z - p.z) >= this.from - 0.5 && nav.bandAt(n.x, n.y, n.z)) {
        const lo = nav.lo + this.pad(), hi = nav.hi - 0.45;
        for (const y of [n.y, hover(nav.lo, nav.hi), lo + 0.2, hi - 0.4]) {
          const yy = clamp(y, lo, hi), d = n.d + Math.abs(yy - n.y);
          if (d > max || (best && d >= best.d)) continue;
          if (!this.sees(cam, n.x, yy, n.z, range, 0.75) || !this.sees(cam, n.x, yy + 0.35, n.z, range, 0.8)) continue;
          if (Math.abs(yy - n.y) > 0.02 && !nav.flyLine(n.x, n.y, n.z, n.x, yy, n.z)) continue;
          best = { n, y: yy, d };
        }
      }
      for (let oz = -1; oz <= 1; oz++) for (let ox = -1; ox <= 1; ox++) {
        if (!ox && !oz) continue;
        const ix = n.ix + ox, iz = n.iz + oz, key = ix + ',' + iz, step = S * Math.hypot(ox, oz);
        if (n.d + step > max || seen.has(key)) continue;
        const x = this.x + ix * S, z = this.z + iz * S;
        if (!nav.bandAt(x, n.y, z)) continue;
        const y = clamp(n.y, nav.lo + this.pad(), nav.hi - 0.45);
        if (!nav.flyLine(n.x, n.y, n.z, x, y, z)) continue;
        seen.add(key);
        Q.push({ ix, iz, x, y, z, d: n.d + Math.hypot(step, y - n.y), prev: n });
      }
    }
    if (!best) return null;
    const W = [{ x: best.n.x, y: best.y, z: best.n.z }];
    for (let n = best.n; n.prev; n = n.prev) W.unshift({ x: n.x, y: n.y, z: n.z });
    return W;
  }
  startChase(fresh) {
    this.state = 'chase'; this.chaseT = fresh ? 0 : TUNE.rear; this.boost = fresh ? TUNE.boostTime + Math.max(0, this.dist - 25) / TUNE.boostSpeed : 0;   // seen from far off, a longer lunge
    this.loseAt = Math.max(TUNE.loseDist, this.dist + 8);
    this.closing = fresh && this.dist > TUNE.approach[0];   // seen from far off, it comes anyway: you have to outrun it
    this.lostT = 0; this.stuckT = 0; this.planT = 0; this.path = null; this.direct = false; this.giveUp = false; this.hidden = false; this.climb = this.turn = this.wallT = 0; this.hid = false; this.sniffT = 0;
    this.tx = this.x; this.ty = this.by; this.tz = this.z; this.fell = -1e9;
    this.events.push({ type: 'seen', x: this.x, z: this.z });
  }
  // you went under: it cannot follow you in, so it waits above you (no lunge, no tiring, no
  // giving up: see the chase in update())
  startCamp() {
    this.camp = true; this.boost = 0; this.closing = false; this.path = null;
    this.events.push({ type: 'camp', x: this.x, z: this.z });
  }
  vanish(cool) {
    this.remove();
    this.cool = cool[0] + Math.random() * cool[1];
  }
  gone() {
    this.events.push({ type: 'gone' });   // stop the chase voice silently
    this.vanish(TUNE.again);
  }
  // the height it would like to be at when it reaches you: halfway up the air you are standing in,
  // or, under a ceiling too high for that (HIGH) or hanging on a wall in it, at your face; just over the water if you swim,
  // and low over it if you are under it
  chestY(p) {
    if (this.camp) return p.waterLevel + TUNE.campY;
    if (this.hid) return p.pit.level + TUNE.sniff[2];
    const n = this.nav, y = p.y + 1.4;
    if (!n.bandAt(p.x, y, p.z)) return y;
    const h = n.hi - n.lo > HIGH || p.y > n.lo + 1 ? clamp(y, n.lo + 0.5, n.hi - 0.55) : hover(n.lo, n.hi);
    return p.swimming || p.pit.depth > 0.5 ? Math.min(h, p.y + 2.3) : h;
  }

  // keep a route to (tx, ty, tz) fresh; the search is spread over frames
  route(dt, tx, ty, tz, every) {
    const nav = this.nav;
    this.planT -= dt;
    if (nav.state === 'busy') {
      if (nav.step(1800) === 'done') {
        const P = nav.path;
        // we have moved on since the search began: join the route at its nearest early node
        let bi = 0, bd = 1e9;
        for (let k = 0; k < Math.min(P.length, 10); k++) { const d = Math.hypot(P[k].x - this.x, P[k].z - this.z); if (d < bd) { bd = d; bi = k; } }
        this.path = P; this.pi = bi; this.steer = bi;
      }
      if (nav.state !== 'busy') nav.state = 'idle';
    } else if (this.planT <= 0) {
      this.planT = every;
      if (nav.begin(this.x, this.by, this.z, tx, ty, tz) !== 'busy') nav.state = 'idle';
    }
  }

  // move the body: along the route (or straight at you), at the height the air there allows
  advance(dt, sp, p) {
    const nav = this.nav;
    let tx = this.x, tz = this.z, ty = null, go = false, up = false;
    if (sp > 0 && this.direct) { tx = p.x; tz = p.z; ty = this.chestY(p); go = true; this.goal.set(tx, ty, tz); }
    else if (sp > 0 && this.path) {
      const P = this.path, last = P.length - 1;
      if (this.pi >= last) this.path = null;
      else {
        // aim at the furthest node ahead that can be flown to in a straight line
        let j = this.pi + 1, line = false;
        for (const k of [24, 16, 10, 6, 4, 3, 2]) {
          const q = this.pi + k;
          if (q <= last && nav.flyLine(this.x, this.by, this.z, P[q].x, alt(P[q]), P[q].z)) { j = q; line = true; break; }
        }
        tx = P[j].x; tz = P[j].z; ty = alt(P[j]); go = true; this.steer = j;
        const inBand = this.by >= P[j].y + 0.42 && this.by <= P[j].h - 0.42;
        // no straight way there: get into that node's band of air first (down off a deck into a
        // void, say), and only then across; it has not got there until it is at its height
        if (!line && !inBand) { ty = clamp(this.by, P[j].y + 0.45, P[j].h - 0.45); up = true; }
        if (Math.hypot(tx - this.x, tz - this.z) < 0.3 && inBand) this.pi = j;
      }
    }
    // at the end of its route beside you with no straight way in (a wall too close to come down
    // beside, the water in the way): it comes down to you there, not up into the middle of the air
    if (ty === null && sp > 0 && Math.hypot(p.x - this.x, p.z - this.z) < 2) ty = this.chestY(p);
    // the band of air it is in now
    let lo = this.fy, hi = this.fy + this.room, pad = 0.45;   // (over water it keeps further off: TUNE.dry)
    if (nav.bandAt(this.x, this.by, this.z)) { lo = nav.lo; hi = nav.hi; pad = this.pad(); }
    if (ty === null) ty = this.low ? this.by : hover(lo, hi);
    let wx = 0, wz = 0;
    this.moved = false;
    // climbing and sinking come out of the same speed as going forward
    let budget = sp * dt, vshare = 0;
    // rising or sinking first, if it can (if the air here does not reach that height, it goes on across)
    if (up && Math.abs(clamp(ty, lo + pad, hi - 0.45) - this.by) > 0.02) { go = false; this.moved = true; }
    if (go) {
      const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
      if (d > 1e-3) {
        if (this.speed > 3 && dx * this.vx + dz * this.vz < TUNE.corner[0] * d * this.speed) this.turn = TUNE.corner[2];
        const dyv = clamp(ty, lo + pad, hi - 0.45) - this.by, l3 = Math.hypot(d, dyv);
        vshare = (budget * Math.abs(dyv)) / l3;   // its share of the speed goes up or down at the same time
        const st = Math.min(d, (budget * d) / l3), ux = dx / d, uz = dz / d, y0 = this.by - RV, y1 = this.by + RV;
        let nx = this.x + ux * st, nz = this.z + uz * st;
        {
          let ok = nav.fits(this.x, this.z, nx, nz, y0, y1);
          // brushing a corner: slide along it
          if (!ok && Math.abs(ux) > 0.15 && nav.fits(this.x, this.z, this.x + Math.sign(ux) * st, this.z, y0, y1)) { nx = this.x + Math.sign(ux) * st; nz = this.z; ok = true; }
          if (!ok && Math.abs(uz) > 0.15 && nav.fits(this.x, this.z, this.x, this.z + Math.sign(uz) * st, y0, y1)) { nx = this.x; nz = this.z + Math.sign(uz) * st; ok = true; }
          if (ok) {
            wx = ((nx - this.x) / dt); wz = ((nz - this.z) / dt);
            this.x = nx; this.z = nz; this.moved = true; budget -= st;
            if (nav.bandAt(this.x, this.by, this.z)) {
              // hauling itself over an edge it could not have walked (a wall top, a railing, the lip of a void) slows it
              if (Math.abs(nav.lo - lo) > 0.35) this.climb = TUNE.climb[1];
              lo = nav.lo; hi = nav.hi; pad = this.pad();
            }
          } else if (nav.bandAt(this.x + ux * 0.25, this.by, this.z + uz * 0.25)) {
            // the air ahead is higher or lower (a stair, a deck, a door): rise or sink into it first
            const want = clamp(clamp(ty, nav.lo + this.pad(), nav.hi - 0.45), lo + pad, hi - 0.45);
            if (Math.abs(want - this.by) > 0.02) { ty = want; this.moved = true; }
          }
        }
      } else this.moved = true;
    }
    const vmax = go || up ? Math.max(0, budget, vshare) : 2.5 * dt;
    const ny = this.by + clamp(clamp(ty, lo + pad, hi - 0.45) - this.by, -vmax, vmax);
    this.by = ny;
    this.fy = lo; this.room = hi - lo;
    const k = Math.min(1, dt * 9);
    this.vx += (wx - this.vx) * k; this.vz += (wz - this.vz) * k;
    this.speed = Math.hypot(this.vx, this.vz);
    // face where it is going; if it is going nowhere, face you
    const want = this.speed > 0.4 ? Math.atan2(-this.vx, -this.vz) : Math.atan2(-(p.x - this.x), -(p.z - this.z));
    this.yaw += wrap(want - this.yaw) * Math.min(1, dt * (this.speed > 0.4 ? 7 : 3));
  }
  // a point `lead` metres along where the body is going (its route, or straight at you); the feet
  // are put down there before the body arrives
  ahead(lead, out) {
    out.set(this.x, this.by, this.z);
    if (lead < 0.05 || this.speed < 0.3) return out;
    let px = this.x, py = this.by, pz = this.z, left = lead;
    const to = (x, y, z) => {
      const d = Math.hypot(x - px, y - py, z - pz);
      if (d >= left) { const t = left / d; out.set(px + (x - px) * t, py + (y - py) * t, pz + (z - pz) * t); return true; }
      left -= d; px = x; py = y; pz = z; out.set(x, y, z);
      return false;
    };
    if (this.direct) to(this.goal.x, this.goal.y, this.goal.z);
    else if (this.path) { const P = this.path; for (let k = Math.max(this.steer, this.pi + 1); k < P.length; k++) if (to(P[k].x, alt(P[k]), P[k].z)) break; }
    else to(this.x + (this.vx / this.speed) * lead, this.by, this.z + (this.vz / this.speed) * lead);
    if (!this.open(out.x, out.y, out.z)) out.set(this.x, this.by, this.z);
    return out;
  }

  // ------------------------------------------------------------------ body and legs
  hips() {
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    for (const L of this.legs) {
      const hx = Math.sin(L.az) * 0.27 * SIZE, hz = -Math.cos(L.az) * 0.32 * SIZE;
      L.hip.set(this.x + hx * cy + hz * sy, this.by + L.hy * SIZE, this.z - hx * sy + hz * cy);
    }
  }
  animate(dt, p) {
    const t = this.time, chase = this.state === 'chase' || this.state === 'catch';
    let ground = this.fy;
    const c = this.air.cell(Math.floor(this.x / CELL), Math.floor(this.z / CELL));
    if (c && c.wat[this.air.ci] > ground && c.wat[this.air.ci] < this.by) ground = c.wat[this.air.ci];
    // it does not bob like something walking; it drifts, and shudders when it hurries
    const bob = Math.sin(t * 1.3) * 0.08 + Math.sin(t * 3.1) * 0.03 + Math.sin(t * 9.5) * 0.03 * Math.min(1, this.speed / 5);
    const cy0 = this.by + bob;
    this.matBody.uniforms.uTime.value = t * (chase ? 1.9 : 1);
    this.matBody.uniforms.uWrithe.value += ((chase ? 0.18 : 0.12) - this.matBody.uniforms.uWrithe.value) * Math.min(1, dt * 3);
    this.core.position.set(this.x, cy0, this.z);
    // (going sideways it hangs back from where it is going, still facing you)
    const side = this.staring ? clamp((this.vx * Math.cos(this.yaw) - this.vz * Math.sin(this.yaw)) * 0.045, -0.6, 0.6) : 0;
    this.core.rotation.set(Math.sin(t * 1.7) * 0.12 - (side ? 0 : Math.min(0.35, this.speed * 0.05)), this.yaw, Math.sin(t * 2.9) * 0.1 + side, 'YXZ');
    // its lights come on when it knows that you have seen it
    this.lit += clamp((chase || this.staring ? 1 : 0) - this.lit, -dt * 4, dt * 5);
    this.face.visible = this.lit > 0; this.face.material.uniforms.uOpen.value = this.lit; this.face.material.uniforms.uTime.value = t;
    if (chase || this.staring) this.auraPos.set(this.x, cy0, this.z);   // (until then it is still where it was last, if it has not lifted yet)
    if (this.cam) this.haze.quaternion.copy(this.cam.quaternion);
    this.haze.position.set(this.x, cy0, this.z);
    this.haze.material.uniforms.uAmt.value = chase || this.staring ? this.aura * 0.9 : 0;
    this.haze.material.uniforms.uTime.value = t;

    // where the body is about to be: the feet are thrown ahead of it along its way
    const A = this.ahead(Math.min(3.5, this.speed * 0.55), this._a);
    const fx = A.x, fy = A.y, fz = A.z;
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const maxStep = this.speed > 3 ? 5 : 3;
    let stepping = 0;
    for (const L of this.legs) if (L.t < 1) stepping++;
    this.tickT -= dt;
    this.hips();
    if (this.state === 'stalk') return this.hang(dt, ground, cy0);   // nobody has seen it yet: it stands as it was put there
    for (let i = 0; i < NLEG; i++) {
      const L = this.legs[i];
      L.hip.y += bob;
      if (L.t < 1) {
        L.t = Math.min(1, L.t + dt / L.dur);
        const e = L.t * L.t * (3 - 2 * L.t), up = Math.sin(Math.PI * L.t) * L.lift;
        L.foot.lerpVectors(L.a, L.b, e);
        L.foot.x += (L.n.x + L.nb.x) * 0.5 * up; L.foot.y += (L.n.y + L.nb.y) * 0.5 * up; L.foot.z += (L.n.z + L.nb.z) * 0.5 * up;
        if (L.t >= 1) {
          L.n.copy(L.nb); stepping--;
          if (this.tickT <= 0) {
            this.tickT = 0.05;
            this.events.push({ type: 'tick', x: L.foot.x, z: L.foot.z, v: Math.min(1, 0.35 + this.speed / 6), heavy: L.len / 7, wet: this.wetAt(L.foot.x, L.foot.y, L.foot.z) });
          }
        }
      } else {
        // has the body left this foot behind?
        const ox = L.off.x * cy + L.off.z * sy, oz = -L.off.x * sy + L.off.z * cy;
        const drift = Math.hypot(L.foot.x - (fx + ox), L.foot.y - (fy + L.off.y), L.foot.z - (fz + oz));
        const stretch = L.foot.distanceTo(L.hip) / L.len;
        const forced = stretch > 0.985;
        const twitch = this.speed < 0.3 && Math.random() < dt * (this.camp ? 0.12 : 0.09);   // waiting over a diver, it cannot keep still
        const free = stepping < maxStep && this.legs[(i + 1) % NLEG].t >= 1 && this.legs[(i + NLEG - 1) % NLEG].t >= 1;
        if (forced || twitch || ((drift > L.slack * L.len || stretch > Math.min(0.95, L.pref + 0.07)) && free)) {
          if (this.findFoot(L, fx, fy, fz) || (A.x !== this.x && this.findFoot(L, this.x, this.by, this.z))) {
            L.a.copy(L.foot); L.t = 0; stepping++;
            const sd = L.a.distanceTo(L.b);
            L.dur = Math.min(0.5, 0.11 + sd * 0.045) * rnd(0.85, 1.15) / (1 + this.speed * 0.05);
            L.lift = this.liftFor(sd);
            L.slack = rnd(0.28, 0.45);
          }
        }
      }
      this.solve(L, dt);
    }
    this.hang(dt, ground, cy0);
  }
  // the strands: two links each, verlet, dragged by the body and stopped by the floor
  hang(dt, ground, y0) {
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), h = Math.min(dt, 0.034);
    for (const S of this.strands) {
      S.p[0].set(this.x + (S.lx * cy + S.lz * sy) * SIZE, y0 + S.ly * SIZE, this.z + (-S.lx * sy + S.lz * cy) * SIZE);
      for (let k = 1; k < 3; k++) {
        const p = S.p[k], q = S.q[k], vx = (p.x - q.x) * 0.9, vy = (p.y - q.y) * 0.9, vz = (p.z - q.z) * 0.9;
        q.copy(p);
        p.x += vx + Math.sin(this.time * 3.1 + S.lx * 40 + k) * 0.6 * h * h; p.y += vy - 7 * h * h; p.z += vz + Math.cos(this.time * 2.3 + S.lz * 40 + k) * 0.6 * h * h;
      }
      for (let it = 0; it < 2; it++) for (let k = 1; k < 3; k++) {
        const a = S.p[k - 1], b = S.p[k], d = this._k.subVectors(b, a), len = d.length() || 1e-4;
        b.copy(a).addScaledVector(d, S.seg / len);
        if (b.y < ground + 0.03) b.y = ground + 0.03;
      }
      this.bone(S.m[0], S.p[0], S.p[1], 1); this.bone(S.m[1], S.p[1], S.p[2], 1);
    }
  }

  // look for the next thing this leg can hold on to, as far out as it likes to reach, from where
  // the body is about to be. cam: keep the whole leg out of the player's view
  findFoot(L, ox, oy, oz, cam = null) {
    const h = this.hit, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), hip = L.hip;
    const want = L.pref * L.len, reach = L.len * 0.96;
    const below = Math.max(0.3, oy - this.fy), above = Math.max(0.3, this.fy + this.room - oy);
    // aimed to land as far out as the leg likes (if the floor or ceiling is too far for that, as far as it can)
    const aim = (h) => Math.asin(Math.min(0.97, h / Math.max(want, Math.min(reach, h / 0.85))));
    let best = -1e9, found = false;
    for (let k = 0; k < 8; k++) {
      // its own way first; if there is nothing that way in reach (a hall too tall for it), the floor, then anything level
      // (lying down, most of them go up over the walls round it, to whatever there is out there)
      const role = this.low && L.role === 0 && k < 3 ? 2 : k < 4 ? L.role : k < 6 ? 0 : 1;
      const az = L.az + (k ? rnd(-0.6, 0.6) : 0);
      let el = role === 0 ? -aim(below) : role === 2 ? aim(above) : rnd(-0.3, 0.35);
      if (k) el += rnd(-0.2, 0.2);
      const ce = Math.cos(el), lx = Math.sin(az) * ce, lz = -Math.cos(az) * ce;
      const dx = lx * cy + lz * sy, dz = -lx * sy + lz * cy, dy = Math.sin(el);
      if (!this.ray(ox, oy, oz, dx, dy, dz, reach, true)) continue;   // (it does not put a foot into water: it stands on it)
      const px = h.x + h.nx * 0.02, py = h.y + h.ny * 0.02, pz = h.z + h.nz * 0.02;
      const d = Math.hypot(px - ox, py - oy, pz - oz), dh = Math.hypot(px - hip.x, py - hip.y, pz - hip.z);
      if (d < 0.6 || dh > reach || dh < 0.5) continue;
      if (!this.clear(hip.x, hip.y, hip.z, px, py, pz)) continue;                         // no leg through a wall
      if (cam && this.sees(cam, px, py, pz, 60, 1.15)) continue;
      const score = -Math.abs(d / L.len - L.pref) * 2 - k * 0.05 + Math.random() * 0.1;
      if (score <= best) continue;
      if (cam) {   // the whole leg, as it will stand
        const n0 = this._m.copy(L.n);
        L.n.copy(this._n.set(h.nx, h.ny, h.nz)); this.wide = WIDE;
        const hidden = this.legHidden(L, this._b.set(px, py, pz), cam, 1.15);
        L.n.copy(n0); this.wide = 0;
        if (!hidden) continue;
      }
      best = score; found = true; L.b.set(px, py, pz); L.nb.set(h.nx, h.ny, h.nz);
      if (found && k >= 3) break;
    }
    if (!found) return false;
    // remember where the foot is relative to where it was put down from, in the body's frame
    const wx = L.b.x - ox, wz = L.b.z - oz;
    L.off.set(wx * cy - wz * sy, L.b.y - oy, wx * sy + wz * cy);
    return true;
  }

  // two-bone IK from hip to foot; the knee goes wherever there is air for it
  solve(L, dt, still = false) {
    this.ik(L, L.foot, L.tip);
    const turn = wrap(this.pole(L, L.tip) - L.theta), lim = still ? 1e9 : dt * 9;
    L.theta += Math.max(-lim, Math.min(lim, turn));
    this.pose(L, L.theta + (still ? 0 : Math.sin(this.time * L.tw + L.ph) * 0.05), L.tip, L.knee, L.hock);
    this.bone(L.m1, L.hip, L.knee, L.th);
    this.bone(L.m2, L.knee, L.hock, L.th);
    this.bone(L.m3, L.hock, L.tip, L.th);
    L.mk.position.copy(L.knee); L.mh.position.copy(L.hock);
  }
  // the plane the knee turns in, for leg L reaching for f: the axis (_d), two directions across
  // it (_u, preferred: out from the body, away from whatever the foot is on, and up; _w), where
  // the knee sits along the axis and how far out; the tip it really reaches goes in tip
  ik(L, f, tip) {
    const hip = L.hip, d3 = this._d.subVectors(f, hip);
    let d = d3.length();
    const reach = L.l1 + L.l2 - 0.02;
    if (d > reach) d = reach;                               // it cannot hold on: the foot drags
    if (d < Math.abs(L.l1 - L.l2) + 0.05) d = Math.abs(L.l1 - L.l2) + 0.05;
    d3.normalize();
    tip.copy(hip).addScaledVector(d3, d);
    this.ikA = (L.l1 * L.l1 - L.l2 * L.l2 + d * d) / (2 * d);
    this.ikH = Math.sqrt(Math.max(0, L.l1 * L.l1 - this.ikA * this.ikA));
    const u = this._u.set(hip.x - this.x, 0, hip.z - this.z).normalize().multiplyScalar(0.5);
    u.x += L.n.x * 0.8; u.y += L.n.y * 0.8 + 0.45; u.z += L.n.z * 0.8;
    u.addScaledVector(d3, -u.dot(d3));
    if (u.lengthSq() < 1e-4) u.set(d3.z, 0, -d3.x);
    u.normalize();
    this._w.crossVectors(d3, u);
  }
  // after ik(): the knee angle with the most air around the bones, close to the leg's own habit
  pole(L, tip) {
    const hip = L.hip, k = this._k, a = this.ikA, hgt = this.ikH;
    let best = 0, bs = 1e9;
    for (const p0 of POLES) {
      const th = p0 + L.bias;
      k.copy(hip).addScaledVector(this._d, a).addScaledVector(this._u, Math.cos(th) * hgt).addScaledVector(this._w, Math.sin(th) * hgt);
      let pen = this.open(k.x, k.y, k.z) ? 0 : 3;
      for (const f of [0.33, 0.66]) {
        if (!this.open(hip.x + (k.x - hip.x) * f, hip.y + (k.y - hip.y) * f, hip.z + (k.z - hip.z) * f)) pen += 1;
        if (!this.open(k.x + (tip.x - k.x) * f, k.y + (tip.y - k.y) * f, k.z + (tip.z - k.z) * f)) pen += 1;
      }
      const s = pen * 10 + Math.abs(wrap(th - L.bias)) * 0.5 + Math.abs(wrap(th - L.theta)) * 0.5;
      if (s < bs) { bs = s; best = th; }
    }
    return best;
  }
  // after ik(): knee and hock for knee angle th. The shin is broken once more, back the other
  // way; less so as the leg straightens
  pose(L, th, tip, knee, hock) {
    const hgt = this.ikH, kx = Math.cos(th), kz = Math.sin(th), u = this._u, w = this._w;
    knee.copy(L.hip).addScaledVector(this._d, this.ikA).addScaledVector(u, kx * hgt).addScaledVector(w, kz * hgt);
    const kk = -L.kink * Math.min(1, hgt / (0.3 * L.len) + 0.25);
    hock.lerpVectors(knee, tip, L.split).addScaledVector(u, kx * kk).addScaledVector(w, kz * kk);
  }
  // is all of leg L out of view with its foot at f (and the knee where it would settle)?
  legHidden(L, f, cam, margin) {
    const tip = this._g, knee = this._h, hock = this._j;
    this.ik(L, f, tip);
    const th = this.pole(L, tip);
    this.pose(L, th, tip, knee, hock);
    return !(this.seesBone(cam, L.hip, knee, 60, margin) || this.seesBone(cam, knee, hock, 60, margin) || this.seesBone(cam, hock, tip, 60, margin));
  }
  liftFor(sd) { return 0.2 + Math.min(1.2, sd * 0.13); }
  bone(m, a, b, th) {
    const d = this._k.subVectors(b, a), len = d.length();
    m.position.copy(a);
    m.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / Math.max(len, 1e-4)));
    m.scale.set(th, len, th);
  }

  // the last moment (main.js CAUGHT): it is on you
  lunge(dt, cam) {
    this.time += dt;
    const f = this._v.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const k = Math.min(1, dt * 60);
    this.x += (cam.position.x + f.x * 1.3 - this.x) * k; this.z += (cam.position.z + f.z * 1.3 - this.z) * k;   // (its front is most of a metre nearer: its lights fill the picture)
    this.by += (cam.position.y + f.y * 1.3 - 0.1 - this.by) * k;
    this.yaw = Math.atan2(-(cam.position.x - this.x), -(cam.position.z - this.z));
    this.core.position.set(this.x, this.by, this.z);
    this.core.rotation.set(0.2, this.yaw, Math.sin(this.time * 40) * 0.2, 'YXZ');
    this.matBody.uniforms.uTime.value = this.time * 3; this.matBody.uniforms.uWrithe.value = 0.24;
    this.haze.position.copy(this.core.position); this.haze.quaternion.copy(cam.quaternion);
    this.auraPos.copy(this.core.position);
    this.face.visible = true; this.face.material.uniforms.uOpen.value = this.lit = Math.min(1.6, this.lit + dt * 12); this.face.material.uniforms.uTime.value = this.time * 2;
    this.hips();
    for (const L of this.legs) this.solve(L, dt);
  }
}
