// What the person holding the camcorder is made of: the shapes of their hands, shoes and head, the camcorder, and the
// tubes their sleeves and trousers are. All of it is generated (sculpt.js), in metres, once. Pure: no three.js.
// How they hold themselves, and what of it is seen, is body.js.
//
// Material of a point: 0 denim, 1 skin, 2 jacket, 3 rubber and leather, 4 hair, 5 plastic, 6 glass, 7 the lamp, 8 the red light.
import { sculpt, cone, egg, smin, len } from './sculpt.js';
import { frand } from './rng.js';

const lin = (h) => [h >> 16, h >> 8 & 255, h & 255].map((v) => (v / 255) ** 2.2);
const mix = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t));

// Whoever it is this time. Plain clothes; every world has been walked through by somebody else (body.js `wear`).
const SKINS = [0xc79a80, 0xb98a6c, 0xa87456, 0x855a40, 0x5e3d2c];
const JACKETS = [0x5c6757, 0x495468, 0x807763, 0x5d6a78, 0x7c8082];
const JEANS = [0x4d6080, 0x454f63, 0x6b7c92, 0x6b6250];
const SHOES = [0x5d5348, 0x2a2b2e, 0x74706a, 0x39424f];
const HAIR = [0x2a201a, 0x3b2c20, 0x15130f, 0x53402c];
export function wardrobe(seed) {
  const pick = (list, n) => lin(list[Math.floor(frand(seed, 461, n) * list.length)]);
  return { skin: pick(SKINS, 1), jacket: pick(JACKETS, 2), jeans: pick(JEANS, 3), shoe: pick(SHOES, 4), hair: pick(HAIR, 5) };
}

// ------------------------------------------------------------------------------------------
// The right hand, open: the wrist at the origin, fingers up (+y), the palm towards -z, the thumb at -x.
// (the left one is the same, mirrored)
// ------------------------------------------------------------------------------------------
const unit = (x, y, z) => { const l = len(x, y, z); return [x / l, y / l, z / l]; };
const cross = (a, b) => unit(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]);
const go = (p, d, l) => [p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l];
const DIGITS = [
  { at: [-.030, .092, .000], d: unit(-.075, 1, 0), l: [.044, .026, .021], r: [.0110, .0101, .0089, .0072] },
  { at: [-.0095, .097, .002], d: unit(-.01, 1, 0), l: [.048, .030, .022], r: [.0112, .0103, .0091, .0074] },
  { at: [.0115, .092, .001], d: unit(.05, 1, 0), l: [.045, .028, .022], r: [.0106, .0097, .0086, .0070] },
  { at: [.0305, .081, -.002], d: unit(.13, 1, 0), l: [.035, .021, .019], r: [.0095, .0086, .0077, .0063] },
  { at: [-.019, .024, -.008], d: unit(-.62, .75, -.16), l: [.043, .033, .027], r: [.0150, .0118, .0104, .0084] },
].map((q, k) => {
  const J = [q.at]; for (const l of q.l) J.push(go(J.at(-1), q.d, l));
  return { ...q, J, axis: cross(q.d, k < 4 ? [0, 0, -1] : unit(.75, .45, -.55)) };
});
export const BONES = 1 + 5 * 3;

// angles, in radians, per finger joint; the thumb's last three; how far the fingers are spread; and what of the hand is where
// the hand is said to be: a point of it (`fix`), or the pads of its two middle fingers (`fix` null)
export const POSES = {
  loose: { f: [.38, .5, .3], t: [.28, .22, .3], spread: .1, fix: [0, .06, -.02] },
  flat: { f: [-.04, .1, .06], t: [-.05, .0, .1], spread: .8, fix: [0, .055, -.021] },
  hook: { f: [.42, 1.18, .5], t: [.5, .35, .45], spread: .25, fix: null },
  bar: { f: [.95, 1.3, .75], t: [.62, .5, .6], spread: 0, fix: [0, .094, -.036] },
  hold: { f: [.62, .62, .4], t: [.5, .3, .2], spread: .15, fix: [0, .075, -.045] },
};
// between two of them
export function blend(out, a, b, k) {
  for (let i = 0; i < 3; i++) { out.f[i] = mix(a.f[i], b.f[i], k); out.t[i] = mix(a.t[i], b.t[i], k); }
  out.spread = mix(a.spread, b.spread, k);
  return out;
}

// 3x4 rows: rotation by a round axis through p, after M
function turn(M, p, u, a, out) {
  const c = Math.cos(a), s = Math.sin(a), t = 1 - c, [x, y, z] = u;
  const R = [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
  const T = [0, 1, 2].map((i) => p[i] - R[i * 3] * p[0] - R[i * 3 + 1] * p[1] - R[i * 3 + 2] * p[2]);
  for (let i = 0; i < 3; i++) {
    const m = M.slice(i * 4, i * 4 + 4);
    for (let j = 0; j < 3; j++) out[i * 4 + j] = m[0] * R[j] + m[1] * R[3 + j] + m[2] * R[6 + j];
    out[i * 4 + 3] = m[0] * T[0] + m[1] * T[1] + m[2] * T[2] + m[3];
  }
  return out;
}
const put = (M, p) => [0, 1, 2].map((i) => M[i * 4] * p[0] + M[i * 4 + 1] * p[1] + M[i * 4 + 2] * p[2] + M[i * 4 + 3]);
const REST = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
// The bones of a hand in a pose: BONES 4x4 matrices, column by column, into `out`. Returns where the pads of its two middle
// fingers are, a finger's thickness under the bone.
export function handBones(pose, out, wobble = 0) {
  const pad = [0, 0, 0];
  const write = (k, M) => { for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) out[k * 16 + j * 4 + i] = M[i * 4 + j]; for (let j = 0; j < 4; j++) out[k * 16 + j * 4 + 3] = j === 3 ? 1 : 0; };
  write(0, REST);
  DIGITS.forEach((q, n) => {
    let M = REST;
    const A = n < 4 ? pose.f : pose.t, vary = n < 4 ? [.94, 1, 1.03, 1.08][n] + wobble * [.1, 0, -.05, .12][n] : 1;
    if (n < 4) M = turn(M, q.J[0], [0, 0, 1], -[-.13, -.02, .07, .17][n] * pose.spread, []);
    for (let k = 0; k < 3; k++) { M = turn(M, q.J[k], q.axis, A[k] * vary, []); write(1 + n * 3 + k, M); }
    if (n === 1 || n === 2) {
      const p = put(M, [q.J[3][0], q.J[3][1] - .008, q.J[3][2] - q.r[3]]);
      for (let i = 0; i < 3; i++) pad[i] += p[i] / 2;
    }
  });
  return pad;
}

export function hand() {
  const chain = (q) => { const c = q.l.map((_, k) => cone(q.J[k], q.J[k + 1], q.r[k], q.r[k + 1])), knob = q.J.slice(1, 3).map((p, k) => egg([p[0], p[1], p[2] + .0012], [q.r[k + 1] * .97, q.r[k + 1] * .9, q.r[k + 1] * .97]));
    return (x, y, z) => { let d = smin(smin(c[0](x, y, z), c[1](x, y, z), .004), c[2](x, y, z), .004); for (const k of knob) d = smin(d, k(x, y, z), .005); return d; }; };
  const digits = DIGITS.map(chain);
  const bones = DIGITS.slice(0, 4).map((q) => cone([q.at[0] * .5, .012, .003], [q.at[0], q.at[1] - .003, q.at[2]], .0135, .0118));
  const pads = [cone([-.014, .016, -.008], [-.030, .046, -.011], .0135, .0125), cone([.016, .014, -.007], [.025, .054, -.009], .0128, .0105), cone([-.02, .075, -.006], [.022, .068, -.006], .0095, .0085)];
  const arm = [cone([-.012, -.045, .002], [-.011, .008, .001], .0195, .0172), cone([.012, -.045, .002], [.011, .008, .001], .0195, .0168)];
  // (tendons over the back of it)
  const cords = DIGITS.slice(0, 4).map((q) => cone([q.at[0] * .4, .03, .0125], [q.at[0], q.at[1], .0095], .0025, .0035));
  const palm = (x, y, z) => {
    let d = 1; for (const b of bones) d = smin(d, b(x, y, z), .014);
    for (const b of pads) d = smin(d, b(x, y, z), .012);
    for (const b of arm) d = smin(d, b(x, y, z), .018);
    for (const b of cords) d = smin(d, b(x, y, z), .008);
    return d;
  };
  const f = (x, y, z) => {
    const p = palm(x, y, z);
    let four = 1; for (let k = 0; k < 4; k++) four = smin(four, digits[k](x, y, z), .0022);
    return smin(smin(p, four, .009), digits[4](x, y, z), .013);
  };
  const near = (x, y, z) => { let k = 0, m = 9; digits.forEach((g, n) => { const d = g(x, y, z); if (d < m) { m = d; k = n; } }); return k; };
  const paint = (x, y, z, nx, ny, nz) => {
    const n = near(x, y, z), q = DIGITS[n], s = (x - q.at[0]) * q.d[0] + (y - q.at[1]) * q.d[1] + (z - q.at[2]) * q.d[2], L = q.l[0] + q.l[1] + q.l[2];
    // (how much redder or paler than the rest: knuckles, finger ends and the heel of the palm; the nails)
    let red = 0, pale = 0;
    if (s > .005) {
      for (const j of [q.l[0], q.l[0] + q.l[1]]) red += .5 * Math.exp(-(((s - j) / .006) ** 2)) * (nz > 0 ? 1 : .4);
      red += .6 * Math.max(0, 1 - (L - s) / .02);
      const up = n < 4 ? nz : nx * -.55 + nz * .75, off = n < 4 ? Math.abs(nx) : 0;
      if (s > L - .009 && s < L + .0045 && up > .55 && off < .72) pale = 1;
    } else red = nz < -.4 ? .35 : .15 * Math.max(0, y / .09);
    return [red, pale, 0, 1];
  };
  const g = sculpt(f, [-.095, -.052, -.045], [.052, .206, .032], .003, paint, .009);
  g.bones = [];
  for (let i = 0; i < g.pos.length; i += 3) {
    const [x, y, z] = g.pos.slice(i, i + 3), n = near(x, y, z), q = DIGITS[n], s = (x - q.at[0]) * q.d[0] + (y - q.at[1]) * q.d[1] + (z - q.at[2]) * q.d[2];
    // which two bones move it, and how much the further one does
    const J = [0, q.l[0], q.l[0] + q.l[1]], wide = n < 4 ? .0085 : .012;
    let a = 0, b = 0, w = 0;
    for (let k = 0; k < 3; k++) if (s > J[k] - wide) { const t = Math.max(0, Math.min(1, (s - J[k] + wide) / (2 * wide))); a = k ? n * 3 + k : 0; b = 1 + n * 3 + k; w = t * t * (3 - 2 * t); }
    if (n === 4) { const t = Math.max(0, Math.min(1, (palm(x, y, z) - digits[4](x, y, z) + .006) / .016)); if (b === 13) w *= t * t * (3 - 2 * t); }
    g.bones.push(a, b, w);
  }
  return g;
}

// ------------------------------------------------------------------------------------------
// A shoe (either foot, near enough): the ankle at the origin, the toe towards -z, the floor at y = -.082
// ------------------------------------------------------------------------------------------
export const SOLE = -.082, BALL = -.115, TOE = -.196;
export function shoe(tint) {
  const flat = (p, r) => (x, z) => Math.hypot(x - p[0], z - p[1]) - r, run = [flat([0, .038], .031), flat([.002, -.02], .028), flat([.003, -.085], .036), flat([.0, -.125], .040), flat([-.004, -.155], .034)];
  const outline = (x, z) => run.reduce((d, g) => smin(d, g(x, z), .055), 1);
  const slab = (x, y, z, lo, hi, r, grow) => {
    const a = outline(x, z) + r - grow, b = Math.abs(y - (lo + hi) / 2) - (hi - lo) / 2 + r;
    return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(0, Math.max(a, b)) - r;
  };
  const up = [cone([-.002, -.052, -.152], [.0, -.046, -.105], .031, .038), cone([.0, -.046, -.105], [0, -.012, -.03], .038, .037), cone([0, -.045, .036], [0, .0, .03], .034, .034), cone([0, -.02, .0], [0, .03, .014], .037, .039)];
  const upper = (x, y, z) => { let d = up.reduce((q, g) => smin(q, g(x, y, z), .03), 1); return Math.max(d, -(y + .072)); };
  const tongue = cone([0, -.004, -.075], [0, .035, -.022], .012, .014);
  const laces = [];
  for (let k = 0; k < 5; k++) { const z = -.108 + k * .017, y = -.0035 + k * .0092; laces.push(cone([-.021, y - .006, z + .004], [.021, y - .004, z - .004], .0032, .0032), cone([.021, y - .006, z + .004], [-.021, y - .004, z - .004], .0032, .0032)); }
  const lace = (x, y, z) => { let d = 1; for (const g of laces) d = Math.min(d, g(x, y, z)); return d; };
  const body = (x, y, z) => smin(upper(x, y, z), tongue(x, y, z), .008), sole = (x, y, z) => slab(x, y, z, -.082, -.056, .006, .003);
  const f = (x, y, z) => smin(Math.min(smin(body(x, y, z), sole(x, y, z), .004), lace(x, y, z)), 1, .001);
  const rubber = lin(0xb9b2a2), string = lin(0xc9c3b4), dark = lin(0x17171a);
  return sculpt(f, [-.07, -.092, -.215], [.07, .078, .09], .0043, (x, y, z, nx, ny, nz) => {
    const s = sole(x, y, z), b = body(x, y, z);
    if (lace(x, y, z) < Math.min(s, b)) return [...string, 3];
    if (s < b) return [...(y < -.076 ? dark : rubber), 3];
    // (stitching round the toe and up the side)
    const seam = Math.min(Math.abs(z + .128 - 6 * x * x), Math.abs(z + .012 + y * .5)) < .0022 ? .55 : 1;
    return [...tint.map((v) => v * seam * (z < -.13 ? .84 : 1)), 3];
  }, .012);
}

// ------------------------------------------------------------------------------------------
// The head: its middle at the origin, the face towards -z. There is not much to see of the face.
// ------------------------------------------------------------------------------------------
export function head(tint) {
  const skull = egg([0, .022, .012], [.075, .092, .092]), jaw = cone([0, -.055, -.042], [0, -.02, -.03], .036, .052), chin = egg([0, -.083, -.062], [.024, .02, .02]), nose = cone([0, -.005, -.082], [0, -.03, -.098], .008, .012), neck = cone([0, -.19, .035], [0, -.05, .02], .058, .053);
  const ears = [-1, 1].map((s) => egg([s * .078, -.008, .008], [.011, .031, .019]));
  const cap = egg([0, .036, .024], [.0835, .094, .098]);
  const face = (x, y, z) => { let d = smin(smin(skull(x, y, z), jaw(x, y, z), .04), neck(x, y, z), .03); d = smin(smin(d, chin(x, y, z), .02), nose(x, y, z), .01); return smin(d, Math.min(ears[0](x, y, z), ears[1](x, y, z)), .006); };
  const hair = (x, y, z) => { const c = cap(x, y, z) + .0025 * Math.sin(x * 190 + z * 60) * Math.sin(y * 70); return Math.max(c, -(y - .012) * .8 - Math.max(0, z + .015) * 1.15 + Math.max(0, .02 - z) * .35 - .012); };
  return sculpt((x, y, z) => Math.min(face(x, y, z), hair(x, y, z)), [-.1, -.2, -.125], [.1, .14, .135], .0075, (x, y, z) => (hair(x, y, z) < face(x, y, z) ? [...tint, 4] : [.15, 0, 0, 1]), .02);
}

// ------------------------------------------------------------------------------------------
// The camcorder: the front of its lens at the origin, looking towards -z
// ------------------------------------------------------------------------------------------
export function camcorder() {
  const g = { pos: [], norm: [], col: [], crease: [], index: [] };
  const add = (P, N, c, m, k = 1) => { g.pos.push(...P); g.norm.push(...N); g.col.push(...c, m); g.crease.push(k); return g.pos.length / 3 - 1; };
  const box = (x, y, z, w, h, d, c, m = 5) => {
    c = lin(c);
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
      const n = [0, 0, 0]; n[a] = s;
      const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => { const p = [0, 0, 0]; p[a] = s; p[(a + 1) % 3] = u; p[(a + 2) % 3] = v; return add([x + p[0] * w / 2, y + p[1] * h / 2, z + p[2] * d / 2], n, c, m); });
      g.index.push(...(s > 0 ? [q[0], q[1], q[2], q[0], q[2], q[3]] : [q[0], q[2], q[1], q[0], q[3], q[2]]));
    }
  };
  // along z, from z0 (radius r0) to z1 (radius r1), closed at the front
  const drum = (x, y, z0, z1, r0, r1, c, m = 5, front = c, fm = m) => {
    const n = 24, C = lin(c), F = lin(front), rim = [];
    for (let k = 0; k <= n; k++) { const a = k / n * 2 * Math.PI, u = Math.cos(a), v = Math.sin(a); rim.push([add([x + r0 * u, y + r0 * v, z0], [u, v, 0], C, m), add([x + r1 * u, y + r1 * v, z1], [u, v, 0], C, m), add([x + r0 * u, y + r0 * v, z0], [0, 0, -1], F, fm)]); }
    const mid = add([x, y, z0], [0, 0, -1], F, fm);
    for (let k = 0; k < n; k++) { const [a, b, e] = rim[k], [c2, d, h] = rim[k + 1]; g.index.push(a, c2, b, b, c2, d, mid, h, e); }
  };
  const black = 0x1d1e20, grey = 0x3a3c3f, pale = 0x6d7073;
  drum(0, 0, -.002, .02, .042, .043, black, 5, 0x050506, 5);        // the wide converter, screwed on
  drum(0, 0, -.0035, -.001, .034, .034, black, 6, 0x07080c, 6);      // its glass
  drum(0, 0, .018, .052, .036, .04, grey);
  box(.006, -.004, .095, .092, .098, .1, grey); box(-.043, -.006, .095, .012, .074, .078, black); box(.006, .047, .096, .07, .012, .092, black);
  box(.055, -.012, .1, .014, .06, .07, 0x141416, 3);                 // the strap the right hand goes through
  box(0, .0665, .03, .054, .034, .03, black); box(0, .0665, .0145, .044, .025, .002, 0xffffff, 7);   // the lamp
  drum(-.03, .055, .022, .07, .011, .011, 0x101011, 3);              // the microphone
  drum(-.012, .03, .14, .182, .016, .02, black, 3);                  // the eyepiece
  box(.036, .031, .0445, .005, .005, .002, 0xff2010, 8);
  box(.02, -.035, .0448, .03, .008, .001, pale);
  return g;
}

// ------------------------------------------------------------------------------------------
// Cloth: a tube through three points (two bones), with a radius that goes by how far down it one is, drawn
// again every frame. `rings` x (`around` + 1) points; `fold(t, a)`: the creases, a part of the radius.
// ------------------------------------------------------------------------------------------
export class Tube {
  constructor(rings, around, radius, fold, material, flatten = null) {
    Object.assign(this, { rings, around, radius, fold, material, flatten });
    const n = rings * (around + 1);
    this.pos = new Float32Array(n * 3); this.norm = new Float32Array(n * 3); this.rest = new Float32Array(n * 3); this.col = new Float32Array(n * 4); this.crease = new Float32Array(n);
    this.index = []; this.r = new Float32Array(n);
    for (let i = 0; i < rings; i++) for (let j = 0; j <= around; j++) {
      const k = i * (around + 1) + j, t = i / (rings - 1), a = j % around / around * 2 * Math.PI;
      this.r[k] = 1 + fold(t, a); this.crease[k] = Math.max(.35, Math.min(1, .86 + 5 * fold(t, a)));
      this.rest.set([j / around, t, 0], k * 3); this.col.set([1, 1, 1, material], k * 4);
      if (i < rings - 1 && j < around) this.index.push(k, k + 1, k + around + 1, k + 1, k + around + 2, k + around + 1);
    }
    this.C = Array.from({ length: rings }, () => [0, 0, 0]);
  }
  // a, j, b: hip, knee, ankle; side: a way that is not along any of it (what the seam is on); soft: how much of a bone the bend takes
  shape(a, j, b, side, soft = .3) {
    const { rings, around, C, pos, norm } = this, L1 = Math.hypot(j.x - a.x, j.y - a.y, j.z - a.z), L2 = Math.hypot(b.x - j.x, b.y - j.y, b.z - j.z), L = L1 + L2 || 1e-3, s = soft * Math.min(L1, L2);
    const on = (d, o) => { const [p, q, e, l] = d < L1 ? [a, j, d, L1] : [j, b, d - L1, L2], u = l > 1e-6 ? e / l : 0; o[0] = p.x + (q.x - p.x) * u; o[1] = p.y + (q.y - p.y) * u; o[2] = p.z + (q.z - p.z) * u; };
    const P = [0, 0, 0], Q = [0, 0, 0];
    for (let i = 0; i < rings; i++) {
      const d = i / (rings - 1) * L, e = d - L1;
      if (Math.abs(e) >= s) on(d, C[i]);
      else {   // round the bend: the parabola between where it starts and where it ends
        const u = (e + s) / (2 * s); on(L1 - s, P); on(L1 + s, Q);
        const k0 = (1 - u) ** 2, k1 = 2 * u * (1 - u), k2 = u * u;
        C[i][0] = k0 * P[0] + k1 * j.x + k2 * Q[0]; C[i][1] = k0 * P[1] + k1 * j.y + k2 * Q[1]; C[i][2] = k0 * P[2] + k1 * j.z + k2 * Q[2];
      }
    }
    let sx = side.x, sy = side.y, sz = side.z;
    for (let i = 0; i < rings; i++) {
      const p = C[Math.max(0, i - 1)], q = C[Math.min(rings - 1, i + 1)], t = unit(q[0] - p[0] || 1e-9, q[1] - p[1], q[2] - p[2]);
      const h = sx * t[0] + sy * t[1] + sz * t[2]; sx -= h * t[0]; sy -= h * t[1]; sz -= h * t[2];
      const l = len(sx, sy, sz) || 1; sx /= l; sy /= l; sz /= l;
      const ux = t[1] * sz - t[2] * sy, uy = t[2] * sx - t[0] * sz, uz = t[0] * sy - t[1] * sx, r = this.radius(i / (rings - 1)), w = this.flatten ? this.flatten(i / (rings - 1)) : 1;
      for (let k = 0; k <= around; k++) {
        const v = (i * (around + 1) + k) * 3, g = k / around * 2 * Math.PI, R = r * this.r[v / 3], c = Math.cos(g) * R, m = Math.sin(g) * R * w;
        pos[v] = C[i][0] + sx * c + ux * m; pos[v + 1] = C[i][1] + sy * c + uy * m; pos[v + 2] = C[i][2] + sz * c + uz * m;
      }
    }
    const W = around + 1;
    for (let i = 0; i < rings; i++) for (let k = 0; k < W; k++) {
      const v = (i * W + k) * 3, u0 = (i * W + (k + around - 1) % around) * 3, u1 = (i * W + (k + 1) % around) * 3, v0 = (Math.max(0, i - 1) * W + k) * 3, v1 = (Math.min(rings - 1, i + 1) * W + k) * 3;
      const ax = pos[u1] - pos[u0], ay = pos[u1 + 1] - pos[u0 + 1], az = pos[u1 + 2] - pos[u0 + 2], bx = pos[v1] - pos[v0], by = pos[v1 + 1] - pos[v0 + 1], bz = pos[v1 + 2] - pos[v0 + 2];
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = len(x, y, z) || 1;
      norm[v] = x / l; norm[v + 1] = y / l; norm[v + 2] = z / l;
    }
  }
}
// a line of (where, how much), smoothed between
const line = (...K) => (t) => { let k = 0; while (k < K.length - 2 && t > K[k + 1][0]) k++; const [a, p] = K[k], [b, q] = K[k + 1], u = Math.max(0, Math.min(1, (t - a) / (b - a))); return p + (q - p) * u * u * (3 - 2 * u); };
const bump = (t, m, w) => Math.exp(-(((t - m) / w) ** 2));
// (creases: across the back of a knee or the inside of an elbow, and stacked up over the shoe or the wrist)
const creased = (seed, joint, end) => (t, a) => {
  const w = (n) => Math.sin(n), k = seed * 7.3;
  return .055 * bump(t, joint, .1) * w(t * 95 + 1.7 * w(a + k) + k) * (.6 + .4 * w(a * 2 + k)) + .06 * end * bump(t, .95, .09) * w(t * 120 + 2.2 * w(a * 1.0 + k * 2)) + .028 * w(t * 17 + 2 * w(a + k) + a * 2 + k) * w(a * 3 + t * 8 + k);
};
export const trouser = (seed) => new Tube(46, 22, line([0, .001], [.022, .05], [.05, .08], [.12, .087], [.5, .063], [.62, .061], [.93, .058], [.985, .06], [.99, .06], [1, .045]), creased(seed, .5, 1), 0, line([0, 1.05], [.4, 1.06], [.6, 1.05], [1, 1.12]));
export const sleeve = (seed) => new Tube(40, 18, line([0, .001], [.022, .036], [.06, .06], [.12, .067], [.45, .054], [.6, .051], [.9, .04], [.925, .043], [.985, .037], [1, .025]), creased(seed, .5, 1), 2);
// the trunk: from under the seat to the neck, the jacket's hem and everything above it
export const trunk = () => new Tube(34, 30, line([0, .02], [.045, .12], [.12, .163], [.2, .166], [.215, .178], [.3, .17], [.48, .156], [.68, .178], [.82, .183], [.9, .14], [.955, .068], [1, .056]),
  (t, a) => (t < .2 ? 0 : .02 * Math.sin(t * 40 + 2 * Math.sin(a * 2)) * Math.sin(a * 3 + 1) + .03 * bump(t, .42, .12) * Math.sin(t * 90 + 1.5 * Math.sin(a + 1))), 2, line([0, .75], [.12, .66], [.4, .64], [.7, .62], [.85, .52], [.94, .8], [1, 1]));
