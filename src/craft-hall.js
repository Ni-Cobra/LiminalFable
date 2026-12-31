// Crafted props (docs/models.md): what stands about in the halls and stores of the sports centre. About 1985 to 1997.
import { poly, circle } from './kit.js';
import { PI, pair, finishes, tube, turned, foot, cap, bolt } from './craft-gymkit.js';

const BEECH = [0xa98a62, 0xb4956b, 0x97784f, 0xa0825c];
// a small wheel on a swivel fork under (x, y, z): y is where it is fixed
export function castor(k, P, x, y, z, yaw, d = .075) {
  k.near(2, () => k.at([x, 0, z], [yaw], () => {
    const off = d * .3, R = d / 2;
    turned(k, P.rubber, [[.012, -.014], [R - .006, -.014], [R, -.007], [R, .007], [R - .006, .014], [.012, .014]], [0, R, -off], [0, 0, -PI / 2], [16, 10, 8]);
    k.near(1, () => { for (const s of pair) k.side([s * .018, 0, 0], () => k.extrude(P.steel, poly(k, [[-off - R * .25, R - .008], [-off + R * .35, R - .01], [.014, y - .012], [-.018, y - .012]]), .003, { r: 0 })); k.tube(P.bolt, [[-.022, R, -off], [.022, R, -off]], .01, {}); });
    k.box(P.steel, [0, y - .008, 0], [.05, .016, .045], { r: 0 });
  }));
}

// ------------------------------------------------------------------------------------------------ Swedish benches, put away one on another
// One bench: a plank to sit on, a narrow rail below to walk along when it is turned over, legs at either end, hooks for the wall bars. 0.34 high
const BENCH = .338;
function bench(k, P, wood, L, shape, hooks) {
  const X = L / 2 - .13;
  if (k.lod > 1) {   // (from across a hall: a plank, a rail and two ends)
    k.box(wood, [0, BENCH - .018, 0], [L, .034, .23], { r: 0 }); k.box(wood, [0, .07, 0], [2 * X, .07, .046], { r: 0 });
    for (const s of pair) k.box(shape ? P.frame : wood, [s * X, BENCH / 2 - .018, 0], [.03, BENCH - .04, .22], { r: 0 });
    return;
  }
  k.box(wood, [0, BENCH - .018, 0], [L, .034, .23], { r: k.lod ? 0 : .007, corner: .02 });
  k.box(wood, [0, .07, 0], [2 * X + .09, .075, .046], { r: k.lod ? 0 : .006 });
  for (const s of pair) {
    const x = s * X;
    if (!shape) {
      // a board on edge, cut away underneath so that it stands on two feet
      k.side([x, 0, 0], () => k.extrude(wood, poly(k, [[-.125, .012], [-.075, .012], [-.05, .045, .02], [.05, .045, .02], [.075, .012], [.125, .012], [.098, BENCH - .034], [-.098, BENCH - .034]]), .03, { r: 0 }));
      k.near(0, () => { for (const t of pair) for (const h of [.26, .29]) bolt(k, P, [x + s * .0152, h, t * .045], [s * PI / 2], .011); });
    } else {
      k.tube(P.frame, [[x, .012, -.11], [x, BENCH - .045, -.075], [x, BENCH - .045, .075], [x, .012, .11]], .028, { bend: .03 });
      k.box(P.frame, [x, BENCH - .036, 0], [.06, .004, .18], { r: 0 });
    }
    for (const t of pair) foot(k, P, x, t * (shape ? .11 : .1), .036, .046, 0, .012);
  }
  if (hooks) k.near(2, () => { for (const t of pair) k.at([0, 0, t * .07], () => k.sheet(P.steel, [[L / 2 - .1, BENCH - .0365], [L / 2 + .02, BENCH - .0365, .006], [L / 2 + .024, BENCH - .002, .008], [L / 2 + .006, BENCH + .006]], .03, .005, { r: .006 })); });
}
function gymstack(k, { shape, r }) {
  const P = finishes(k), wood = k.of('varnish', 0xffffff, { tint: 1, wear: 1.7, grime: .6 });
  for (const t of pair) {
    const x0 = r.range(-.02, .02);
    for (let i = 0; i < 3; i++) {
      const x = x0 + r.range(-.025, .025), z = t * .245 + r.range(-.012, .012), yaw = r.range(-.012, .012), over = i === 1, hooks = r() < .8;
      // (the one in the middle is on its back, its top to the top of the one under it)
      if (over) k.at([x, 2 * BENCH + .001, z], [yaw, PI], () => bench(k, P, wood, 1.44, shape, hooks));
      else k.at([x, i * BENCH + (i ? .0015 : 0), z], [yaw + (i === 2 ? PI : 0)], () => bench(k, P, wood, 1.44, shape, hooks));
    }
  }
}

// ------------------------------------------------------------------------------------------------ the trolley the balls are kept in
const TIERS = [.3, .68];
function gymrack(k, { r }) {
  const P = finishes(k), X = .71, Z = .21;
  for (const s of pair) {
    const x = s * X;
    // an end: one length of tube bent over, and a bar across its foot
    tube(k, P.frame, [[x, .1, -Z], [x, 1.07, -Z, .09], [x, 1.07, Z, .09], [x, .1, Z]], .03, .03, { up: [1, 0, 0], oval: true, bend: .09, ends: false });
    tube(k, P.frame, [[x, .11, -Z - .012], [x, .11, Z + .012]], .032, .032, { oval: true });
    for (const t of pair) castor(k, P, x, .098, t * (Z - .012), r.range(-PI, PI));
    for (const y of TIERS) tube(k, P.frame, [[x, y - .03, -Z], [x, y - .03, Z]], .022, .022, { oval: true, ends: false });
    k.near(1, () => k.tube(P.grip, [[x, 1.07, -.11], [x, 1.07, .11]], .038, {}));
  }
  for (const y of TIERS) for (const t of pair) {
    k.tube(P.chrome, [[-X, y, t * .085], [X, y, t * .085]], .022, {});
    k.tube(P.frame, [[-X, y + .13, t * Z], [X, y + .13, t * Z]], .02, {});
  }
  k.tube(P.frame, [[-X, .11, 0], [X, .11, 0]], .03, {});
}
function ballsOf(r) {
  const out = [], D = .24, up = Math.sqrt((D / 2 + .011) ** 2 - .085 ** 2);
  for (const y of TIERS) for (let i = 0; i < 5; i++) if (r() < .82) out.push([(i - 2) * .262 + r.range(-.012, .012), y + up, r.range(-.004, .004), D, r.pick([0xb35a26, 0xb35a26, 0x9c4a20]), 21]);
  return out;
}


// ------------------------------------------------------------------------------------------------ what is jumped over, and balanced on
// The vaulting box: tapering frames of boards one on another, finger jointed at the corners, a hand hole in each long side, a padded top in
// leather. 5 sections, 1.05 high (the cells it stands in are 1.15)
const SUEDE = [0x9c7b52, 0x8a5f3c, 0xa98b62];
function vault(k, { r }) {
  const wood = k.of('varnish', 0xffffff, { tint: 1, wear: 1.8, grime: .7 }), dark = k.of('dark', 0x17100a), leather = k.of('leather', 0xffffff, { tint: 2, wear: 1.8, grime: .7 }), P = finishes(k);
  const N = 5, H = .192, W = (y) => 1.36 - .24 * y, D = (y) => .8 - .34 * y, offs = [];
  for (let i = 0; i < N; i++) offs.push([r.range(-.008, .008), r.range(-.006, .006), r.range(-.01, .01)]);
  for (let i = 0; i < N; i++) {
    const y = i * (H + .002), [ox, oz, yaw] = offs[i];
    k.at([ox, 0, oz], [yaw], () => {
      if (k.lod > 2) { k.box(wood, [0, y + H / 2, 0], [W(y + H / 2), H - .006, D(y + H / 2)], { r: 0 }); return; }
      k.loft(wood, [{ y, w: W(y), d: D(y), corner: .006 }, { y: y + H, w: W(y + H), d: D(y + H), corner: .006 }], { r: .004, wall: k.lod ? 0 : .028 });
      // (which way the faces lean)
      const lz = Math.atan((D(y) - D(y + H)) / 2 / H), lx = Math.atan((W(y) - W(y + H)) / 2 / H), my = y + H * .46;
      for (const s of pair) {
        k.near(2, () => k.box(dark, [0, my + .02, s * (D(my + .02) / 2 + .0012)], [.14, .042, .002], { r: .001, up: 'z', corner: .021, turn: [0, -s * lz] }));
        k.near(0, () => { for (let j = 0; j < 5; j += 2) { const h = y + H * (j + .5) / 5; k.box(k.of('wood', 0x6c5030, { grime: .6 }), [s * (W(h) / 2 - .016), h, D(h) / 2 + .0012], [.028, H / 5 - .001, .0018], { r: 0, turn: [0, -lz] }); k.box(k.of('wood', 0x6c5030, { grime: .6 }), [s * (W(h) / 2 - .016), h, -D(h) / 2 - .0012], [.028, H / 5 - .001, .0018], { r: 0, turn: [0, lz] }); } });
        k.near(2, () => k.box(dark, [s * (W(my) / 2 + .0012), my + .02, 0], [.002, .038, .11], { r: .001, up: 'x', corner: .019, turn: [0, 0, s * lx] }));
      }
    });
  }
  // the top: stuffed, the leather pale where hands come down on it
  const y = N * (H + .002), [ox, oz, yaw] = offs[N - 1], w = W(y) + .03, d = D(y) + .03;
  k.at([ox * .5, 0, oz * .5], [yaw], () => {
    const row = (yy, i) => ({ y: yy, w: w - 2 * i, d: d - 2 * i, corner: Math.max(.01, .06 - i) });
    if (k.lod > 1) k.box(leather, [0, y + .045, 0], [w, .09, d], { r: 0 });
    else k.loft(leather, [row(y, .006), row(y + .015, 0), row(y + .055, -.003), row(y + .08, .012), row(y + .093, .05), row(y + .098, .16)], {});
    k.near(1, () => k.tube(leather, [[-w / 2 + .004, y + .02, -d / 2 + .004, .05], [w / 2 - .004, y + .02, -d / 2 + .004, .05], [w / 2 - .004, y + .02, d / 2 - .004, .05], [-w / 2 + .004, y + .02, d / 2 - .004, .05]], .007, { closed: true, ends: false }));
  });
}
// The horse: a long stuffed body in hide with two arched pommels, on two pairs of legs that are let out with a pin
function gymhorse(k, { r }) {
  const P = finishes(k), hide = k.of('leather', 0xffffff, { tint: 1, wear: 2, grime: .7 }), wood = k.of('varnish', 0xc4a472, { wear: 1.8, grime: .6 }), y = .78, L = 1.6, W = .36, out = r.range(.29, .32);
  const row = (yy, i) => ({ y: yy, w: L - 2 * i, d: W - 2 * i, corner: Math.max(.02, .17 - i) });
  if (k.lod > 2) k.box(hide, [0, y + .14, 0], [L, .28, W], { r: 0 });
  else k.loft(hide, [row(y, .07), row(y + .025, .022), row(y + .08, 0), row(y + .21, 0), row(y + .27, .03), row(y + .305, .085), row(y + .318, .15)], { smooth: false });
  k.near(1, () => { for (const [h, i] of [[.08, 0], [.21, 0]]) k.tube(hide, [[-L / 2 + i, y + h, -W / 2 + i, .17], [L / 2 - i, y + h, -W / 2 + i, .17], [L / 2 - i, y + h, W / 2 - i, .17], [-L / 2 + i, y + h, W / 2 - i, .17]], .008, { closed: true, ends: false }); });
  for (const s of pair) {
    // a pommel: a wooden grip bent in an arch, on its plate
    const x = s * .21;
    k.box(P.steel, [x, y + .316, 0], [.07, .008, .31], { r: .002, corner: .02 });
    k.tube(wood, [[x, y + .318, -.14], [x, y + .42, -.11, .06], [x, y + .42, .11, .06], [x, y + .318, .14]], .034, {});
    k.near(2, () => { for (const t of pair) turned(k, P.steel, [[.026, 0], [.024, .03], [.02, .032]], [x, y + .318, t * .14], [0], [12, 8]); });
    // the legs, splayed both ways, an inner tube that comes out of an outer one
    const lx = s * .52;
    k.box(P.frame, [lx, y - .02, 0], [.16, .045, .26], { r: .006 });
    for (const t of pair) {
      tube(k, P.frame, [[lx, y - .03, t * .1], [lx + s * .09, .42, t * .2]], .06, .06, { up: [1, 0, 0] });
      k.tube(P.chrome, [[lx + s * .088, .44, t * .197], [lx + s * .17, .05, t * out]], .038, {});
      k.near(1, () => { k.tube(P.black, [[lx + s * .09, .42, t * .2], [lx + s * .099, .385, t * .207]], .07, {}); k.tube(P.bolt, [[lx + s * .095 - .045, .4, t * .203], [lx + s * .095 + .045, .4, t * .203]], .012, {}); });
      k.box(P.rubber, [lx + s * .175, .016, t * out], [.14, .032, .1], { r: .008, corner: .025 });
    }
    k.tube(P.frame, [[lx + s * .08, .46, -.19], [lx + s * .08, .46, .19]], .03, {});
  }
}
// A box to jump on to: 0 of birch ply, screwed, with slots for the hands and a sheet of rubber on top; 1 of foam in a vinyl cover
function box(k, { shape, r }) {
  const w = .86, d = .72, h = .74, turn = r.range(-.05, .05);
  k.at([0, 0, 0], [turn], () => {
    if (!shape) {
      const ply = k.of('ply', 0xc49a62, { wear: 1.6, grime: .7 }), dark = k.of('dark', 0x17100a), mat = k.of('rubber', 0x3a3c40, { grime: 1, wear: 1.6 }), screw = k.of('steel', 0x8c8f90);
      k.loft(ply, [{ y: 0, w, d, corner: .012 }, { y: h - .012, w, d, corner: .012 }], { r: .006 });
      k.box(mat, [0, h - .006, 0], [w - .03, .012, d - .03], { r: .004, corner: .02 });
      for (const [a, W2, D2] of [[0, w, d], [PI, w, d], [PI / 2, d, w], [-PI / 2, d, w]]) k.at([0, 0, 0], [a], () => {
        k.near(2, () => k.box(dark, [0, h - .2, D2 / 2 + .0008], [.17, .052, .0012], { r: .001, up: 'z', corner: .025 }));
        k.near(0, () => { for (const s of pair) for (let i = 0; i < 4; i++) k.drum(screw, [s * (W2 / 2 - .03), .08 + i * .19, D2 / 2], .011, .0016, { turn: [0, PI / 2] }); });
      });
    } else {
      const vinyl = k.of('vinyl', 0xffffff, { tint: 1, grime: .7, wear: 1.5 });
      k.loft(vinyl, [{ y: 0, w: w - .03, d: d - .03, corner: .05 }, { y: .02, w, d, corner: .055 }, { y: h - .03, w, d, corner: .055 }, { y: h - .008, w: w - .03, d: d - .03, corner: .045 }, { y: h, w: w - .12, d: d - .12, corner: .02 }], {});
      k.near(1, () => { for (const y of [.022, h - .028]) k.tube(vinyl, [[-w / 2 + .006, y, -d / 2 + .006, .055], [w / 2 - .006, y, -d / 2 + .006, .055], [w / 2 - .006, y, d / 2 - .006, .055], [-w / 2 + .006, y, d / 2 - .006, .055]], .011, { closed: true, ends: false }); });
      k.near(1, () => { for (const s of pair) k.tube(k.of('canvas', 0x26282c), [[s * (w / 2 - .004), h * .55, -.09], [s * (w / 2 + .03), h * .55, -.05, .02], [s * (w / 2 + .03), h * .55, .05, .02], [s * (w / 2 - .004), h * .55, .09]], .03, { section: [.004, .045, .001], up: [0, 1, 0] }); });
    }
  });
}
// The beam: a rail ten centimetres wide in suede, four metres of it, on two steel uprights with wide feet
function beam(k) {
  const P = finishes(k), suede = k.of('leather', 0xb59a72, { wear: 2, grime: .8, gloss: -.8 }), L = 3.9, top = .95;
  if (k.lod > 2) k.box(suede, [0, top - .07, 0], [L, .14, .1], { r: 0 });
  else k.loft(suede, [{ y: top - .15, w: L, d: .05, corner: .02 }, { y: top - .125, w: L, d: .085, corner: .02 }, { y: top - .08, w: L, d: .11, corner: .015 }, { y: top - .012, w: L, d: .11, corner: .012 }, { y: top, w: L, d: .088, corner: .01 }], {});
  k.near(1, () => { for (const s of pair) { k.box(suede, [s * (L / 2 + .002), top - .07, 0], [.006, .12, .09], { r: .002, up: 'x', corner: .02 }); for (const z of pair) k.tube(suede, [[-L / 2 + .02, top - .025, z * .0552], [L / 2 - .02, top - .025, z * .0552]], .004, { ends: false }); } });
  for (const s of pair) {
    const x = s * 1.35;
    k.box(P.frame, [x, top - .16, 0], [.18, .035, .09], { r: .005 });
    tube(k, P.frame, [[x, .09, 0], [x, .56, 0]], .085, .065);
    k.tube(P.chrome, [[x, .55, 0], [x, top - .17, 0]], .05, {});
    k.near(1, () => { k.tube(P.black, [[x, .555, 0], [x, .585, 0]], .09, {}); k.tube(P.bolt, [[x - .06, .53, 0], [x + .06, .53, 0]], .012, {}); k.lathe(P.black, [[0, 0], [.014, .004, .004], [.014, .016, .004], [0, .02]], { at: [x + .058, .53, 0], turn: [0, 0, -PI / 2] }); });
    // the foot: a flat bar across, pads under its ends, stays up to the post
    tube(k, P.frame, [[x, .042, -.34], [x, .042, .34]], .1, .05, { oval: true });
    for (const t of pair) { k.box(P.rubber, [x, .009, t * .3], [.12, .018, .1], { r: .004, corner: .02 }); tube(k, P.frame, [[x, .06, t * .2], [x, .28, t * .028]], .025, .025, { up: [1, 0, 0] }); }
  }
}
// Four mats in a pile, not quite in line, each with its webbing loops and its corners worn
function mats(k, { shape, r }) {
  const a = k.of('vinyl', 0xffffff, { tint: 1, grime: .8, wear: 1.7 }), b = k.of('vinyl', 0xffffff, { tint: 2, grime: .8, wear: 1.7 }), strap = k.of('canvas', 0x2d2f33, { grime: .7 });
  const W = 1.86, D = 1.28, H = .146, odd = r.int(1, 3), at = [0, 1, 2, 3].map(() => [r.range(-.055, .055), r.range(-.07, .07), r.range(-.045, .045), r.range(0, .008)]);
  for (let i = 0; i < 4; i++) {
    const [x, z, yaw, sag] = at[i], vinyl = i === (shape ? odd : 3) ? b : a, y = i * (H - .003);
    k.at([x, y, z], [yaw], () => {
      const row = (yy, q) => ({ y: yy, w: W - 2 * q, d: D - 2 * q, corner: Math.max(.012, .045 - q) });
      if (k.lod > 2) { k.box(vinyl, [0, H / 2, 0], [W, H - .006, D], { r: 0 }); return; }
      k.bend(([px, py, pz]) => [px, py - (i ? sag : 0) * ((px / W * 2) ** 2 + (pz / D * 2) ** 2), pz], .8, () => k.loft(vinyl, [row(0, .022), row(.014, .003), row(.04, 0), row(H - .04, 0), row(H - .012, .004), row(H - .002, .024)], {}));
      k.near(0, () => {
        for (const h of [H - .015]) k.tube(vinyl, [[-W / 2 + .006, h, -D / 2 + .006, .045], [W / 2 - .006, h, -D / 2 + .006, .045], [W / 2 - .006, h, D / 2 - .006, .045], [-W / 2 + .006, h, D / 2 - .006, .045]], .009, { closed: true, ends: false });
      });
      k.near(1, () => {
        for (const s of pair) for (const t of [-.42, .42]) k.tube(strap, [[t - .09, H / 2, s * (D / 2 - .002)], [t - .06, H / 2 - .012, s * (D / 2 + .022), .02], [t + .06, H / 2 - .012, s * (D / 2 + .022), .02], [t + .09, H / 2, s * (D / 2 - .002)]], .03, { section: [.004, .04, .0012], up: [0, 1, 0] });
      });
    });
  }
}
// The goal: posts banded red, a crossbar, the frame behind that holds the net out, and the net
function goal(k, { w, d, h }) {
  const white = k.of('enamel', 0xd9d8d0, { wear: 1.5, grime: .7 }), red = k.of('enamel', 0x9c2c24, { wear: 1.5, grime: .7 }), steel = k.of('steel', 0x9a9d9e, { grime: .7 }), cord = k.of('canvas', 0xd4d2c4, { grime: .7 });
  const X = w / 2 - .22, Z = d / 2 - .25, top = h - .06, bands = Math.round(top / .24);
  for (const s of pair) {
    for (let i = 0; i < bands; i++) k.tube(i % 2 ? red : white, [[s * X, i * top / bands, Z], [s * X, (i + 1) * top / bands, Z]], .08, { ends: false });
    k.tube(steel, [[s * X, .025, Z], [s * X, .025, -Z]], .045, {});
    k.tube(steel, [[s * X, top, Z - .02], [s * X, top - .04, Z - .3, .1], [s * X, .05, -Z]], .034, {});
  }
  const n = Math.round(2 * X / .28);
  for (let i = 0; i < n; i++) k.tube(i % 2 ? red : white, [[-X - .04 + i * (2 * X + .08) / n, top + .02, Z], [-X - .04 + (i + 1) * (2 * X + .08) / n, top + .02, Z]], .08, { ends: i === 0 || i === n - 1 });
  k.tube(steel, [[-X, .025, -Z], [X, .025, -Z]], .045, {});
  // the net: over the back, and a side each
  const back = [[-X, top, Z - .04], [X, top, Z - .04], [X, .045, -Z + .01], [-X, .045, -Z + .01]], slack = (u, v) => [0, -.05 * Math.sin(u * PI) * Math.sin(v * PI), -.05 * Math.sin(u * PI) * Math.sin(v * PI)];
  const cell = k.lod ? .26 : .13;
  k.mesh(cord, back, Math.round(2 * X / cell), Math.round(Math.hypot(top, 2 * Z) / cell), .005, { bulge: slack });
  for (const s of pair) k.mesh(cord, [[s * (X + .006), top - .035, Z - .05], [s * (X + .006), top - .035, Z - .06], [s * (X + .006), .055, -Z + .025], [s * (X + .006), .055, Z - .05]], Math.round(2 * Z / cell), Math.round(top / cell), .005);
}
// A backboard and its ring: a sheet of painted ply in a steel edge, the square over the ring, the ring on its sprung plate, a net of cord
function hoop(k, { r }) {
  const board = k.of('enamel', 0xd8d7cf, { grime: .8, wear: 1.5 }), edge = k.of('powder', 0x4a4d50, { wear: 1.5 }), red = k.of('enamel', 0x9c3124, { wear: 1.6 }), orange = k.of('powder', 0xc0582a, { wear: 1.8, grime: .5 }), cord = k.of('canvas', 0xd8d5c8, { grime: .9 });
  const z = -.26, Y = .27, cz = .03, R = .226, sag = r.range(0, 1);
  k.box(board, [0, .52, z], [1.14, 1.0, .03], { r: .003, up: 'z' });
  k.tube(edge, [[-.575, .015, z], [-.575, 1.025, z, .02], [.575, 1.025, z, .02], [.575, .015, z]], .032, { closed: true, section: [.022, .04, .004], up: [0, 0, 1] });
  for (const [x, y, w, h] of [[0, .315, .6, .032], [0, .735, .6, .032], [-.284, .525, .032, .39], [.284, .525, .032, .39]]) k.box(red, [x, y, z + .0158], [w, h, .0016], { r: 0 });
  k.near(1, () => { for (const x of pair) for (const y of pair) bolt(k, { bolt: edge }, [x * .52, .52 + y * .45, z + .015], [0], .02); });
  // the plate the ring is fixed to, and the two stays under it
  k.box(orange, [0, Y - .02, z + .024], [.17, .13, .014], { r: .004, up: 'z', corner: .012 });
  k.box(orange, [0, Y - .004, z + .065], [.11, .014, .085], { r: .003 });
  for (const s of pair) k.tube(orange, [[s * .055, Y - .07, z + .034], [s * .12, Y - .008, cz - R + .045]], .016, {});
  const n = [32, 20, 12, 8][k.lod];
  k.tube(orange, Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI; return [Math.sin(a) * R, Y, cz + Math.cos(a) * R]; }), .019, { closed: true, ends: false });
  // the net: strings knotted in diamonds, narrowing, and hanging a little askew
  if (k.lod < 3) {
    const m = 12, rows = k.lod ? 2 : 4, P = (i, j) => { const a = (i + (j % 2) * .5) / m * 2 * PI, t = j / rows, q = R - .012 - .085 * t + (j === rows ? .012 : 0); return [Math.sin(a) * q + .02 * sag * t * t, Y - .012 - .4 * t - (j ? .012 * Math.sin(a * 2 + sag * 3) * t : 0), cz + Math.cos(a) * q]; };
    for (let i = 0; i < m; i++) for (const s of [0, 1]) k.tube(cord, Array.from({ length: rows + 1 }, (_, j) => P(i + (s ? Math.ceil(j / 2) : -Math.floor(j / 2)), j)), .0065, { ends: false });
    k.near(1, () => { for (let i = 0; i < m; i++) { const [x, y, zz] = P(i, 0); k.tube(cord, [[x, y + .018, zz], [x, y - .004, zz]], .012, {}); } });
  }
}

// ------------------------------------------------------------------------------------------------ what is played with, left lying
// (each lies on the floor, its length along z)
function bat(k, { shape }) {
  const body = shape === 0 ? k.of('varnish', 0xc09a66, { wear: 1.8, grime: .7 }) : k.of('powder', 0xffffff, { tint: 1, wear: 2, gloss: .5, grime: .5 }), tape = k.of('leather', 0x2b2a2a, { wear: 1.6 }), y = .033;
  k.at([0, y, -.43], [0, PI / 2], () => {
    k.lathe(body, [[0, .005], [.026, .0, .004], [.0255, .012, .004], [.0135, .03, .012], [.0135, .29], [.019, .42, .1], [.033, .62, .2], [.0332, .84, .012], [.022, .862, .006], [0, .862]]);
    k.near(2, () => turned(k, tape, [[.0147, 0], [.0147, .22], [.0136, .235]], [0, .035, 0], [0], [14, 10, 8]));
    k.near(0, () => { for (let i = 0; i < 9; i++) k.tube(tape, Array.from({ length: 13 }, (_, j) => { const a = j / 12 * 2 * PI; return [Math.cos(a) * .0151, .048 + i * .023 + j / 12 * .012, Math.sin(a) * .0151]; }), .0016, { ends: false }); });
    if (shape) k.near(1, () => turned(k, k.of('enamel', 0xd8d4c4), [[.0335, 0], [.0335, .05]], [0, .7, 0], [0], [20, 14]));
  });
}
// A racket flat on the floor: the head an oval of bent frame strung both ways, a throat, a grip bound in tape
function racket(k, { shape }) {
  const frame = shape ? k.of('powder', 0xffffff, { tint: 1, wear: 2, gloss: .6 }) : k.of('varnish', 0xb8925e, { wear: 1.8, grime: .5 }), tape = k.of('leather', 0x2e2c2b, { wear: 1.7 }), gut = k.of('plastic', 0xd6d2bc, { grime: .5 });
  const y = .012, a = .118, b = .162, z = -.155, n = [28, 18, 12, 8][k.lod];
  k.tube(frame, Array.from({ length: n }, (_, i) => { const t = i / n * 2 * PI; return [Math.sin(t) * a, y, z + Math.cos(t) * b]; }), .022, { closed: true, ends: false, section: [.012, .022, .004], up: [0, 1, 0] });
  // strings: every one from rim to rim
  if (k.lod < 1) for (let i = -6; i <= 6; i++) { const x = i * .0165, q = Math.sqrt(1 - (x / a) ** 2) * b; k.tube(gut, [[x, y, z - q], [x, y, z + q]], .0017, { ends: false }); }
  if (k.lod < 1) for (let i = -8; i <= 8; i++) { const u = i * .0175, q = Math.sqrt(1 - (u / b) ** 2) * a; k.tube(gut, [[-q, y + .0015, z + u], [q, y + .0015, z + u]], .0017, { ends: false }); }
  if (k.lod > 0 && k.lod < 3) { const v = k.veil(gut, .25); k.grid(v, n, 1, (i, j) => { const t = i / n * 2 * PI, s = j ? 1 : .02; return [Math.sin(t) * a * s, y, z + Math.cos(t) * b * s]; }, { wrap: true }); }
  // the throat, two arms running into the handle
  for (const s of pair) k.tube(frame, [[s * .068, y, z + .13], [s * .022, y, .06, .06], [s * .008, y, .13]], .016, {});
  k.tube(frame, [[-.042, y, z + .15], [.042, y, z + .15]], .012, {});
  k.tube(frame, [[0, y, .09], [0, y, .17]], .024, {});
  k.tube(tape, [[0, .0155, .16], [0, .0155, .345]], .03, { section: [.033, .029, .009], up: [0, 1, 0] });
  k.near(1, () => { k.box(frame, [0, .0155, .352], [.036, .031, .014], { r: .005 }); });
  k.near(0, () => { for (let i = 0; i < 7; i++) k.box(k.of('dark', 0x151515), [0, .0305, .175 + i * .025], [.03, .0006, .003], { r: 0, turn: [.5] }); });
}
function paddle(k, { r }) {
  const wood = k.of('ply', 0xbb9060, { wear: 1.8 }), red = k.of('rubber', 0x9c2a24, { wear: 1.6, grime: .4 }), black = k.of('rubber', 0x2a2a2d, { wear: 1.6 }), up = r() < .5;
  const blade = (s) => poly(k, [[0, .085 * s, .075], [.077 * s, .045 * s, .08], [.076 * s, -.045 * s, .07], [.022 * s, -.076 * s, .02], [-.022 * s, -.076 * s, .02], [-.076 * s, -.045 * s, .07], [-.077 * s, .045 * s, .08]]);
  k.lying([0, .0072, -.04], () => k.extrude(wood, blade(1), .0062, { r: .001 }));
  for (const s of pair) k.lying([0, .0072 + s * .0042, -.04], () => k.extrude((s > 0) === up ? red : black, blade(.985), .0022, { r: .0008 }));
  k.box(k.of('varnish', 0xa87a4a, { wear: 1.8 }), [0, .011, .074], [.029, .022, .098], { r: .009, corner: .006 });
  k.near(1, () => k.print([0, .0225, .085], [.018, .018], 12, { turn: [0, -PI / 2], paper: 0xc9bfa0 }));
}
// A javelin, stood as if it were upright: its steel head downwards, bound with cord where it is held
function javelin(k) {
  const shaft = k.of('powder', 0xffffff, { tint: 1, wear: 1.6, gloss: .5 }), cord = k.of('canvas', 0xc9c4ae, { wear: 1.4 }), steel = k.of('chrome', 0xb8babb);
  k.tube(shaft, [[0, .24, 0], [0, .7, 0], [0, 1.25, 0], [0, 1.8, 0], [0, 2.3, 0]], .03, { size: (t) => (t < .5 ? .72 + .56 * t : 1.28 - .92 * (t - .5) * 1.5), ends: true });
  k.lathe(steel, [[0, 0], [.006, .06, .004], [.0115, .18, .01], [.011, .245], [0, .245]]);
  if (k.lod < 2) k.coil(cord, [[0, .93, 0], [0, 1.09, 0]], .006, .04, .0062); else k.tube(cord, [[0, .93, 0], [0, 1.09, 0]], .037, {});
}
// A hurdle: two feet with weights in them, two uprights that slide, a board across
function hurdle(k, { shape, r }) {
  const P = finishes(k), board = k.of('enamel', 0xd9d7cc, { wear: 1.7, grime: .7 }), paint = k.of('enamel', 0xffffff, { tint: 1, wear: 1.7 }), tip = shape ? r.range(.07, .14) : 0, h = .76;
  for (const s of pair) {
    const x = s * .42;
    tube(k, P.steel, [[x, .022, -.15], [x, .022, .28]], .042, .032); cap(k, P, [x, .022, .288], [.046, .036, .014]); cap(k, P, [x, .022, -.158], [.046, .036, .014]);
    // the weight that makes it come back up
    k.box(P.iron, [x, .048, .2], [.06, .035, .1], { r: .008, corner: .014 });
    tube(k, P.frame, [[x, .03, -.12], [x, .42, -.12]], .04, .028);
    k.tube(P.chrome, [[x, .41, -.12], [x, h - .05, -.12]], .022, {});
    k.near(1, () => { k.box(P.black, [x, .425, -.12], [.05, .045, .038], { r: .006 }); turned(k, P.black, [[0, 0], [.014, .003], [.014, .016], [0, .018]], [x + s * .025, .425, -.12], [0, 0, -s * PI / 2], [12, 8]); });
  }
  k.tube(P.frame, [[-.42, .06, -.12], [.42, .06, -.12]], .024, {});
  k.at([0, h - .01, -.12], [0, 0, tip * .35], () => {
    k.box(board, [0, 0, 0], [.99, .072, .022], { r: .006, up: 'z', corner: .006 });
    for (const x of [-.33, 0, .33]) k.box(paint, [x, 0, .0118], [.14, .0725, .0012], { r: 0 });
    for (const x of [-.33, 0, .33]) k.box(paint, [x, 0, -.0118], [.14, .0725, .0012], { r: 0 });
  });
}
// A trolley of welded wire for balls, its sides of mesh
function cart(k, { w, d, h, r }) {
  const P = finishes(k), X = w / 2 - .05, Z = d / 2 - .05, y0 = .15, top = h - .02;
  for (const s of pair) for (const t of pair) { tube(k, P.frame, [[s * X, .09, t * Z], [s * X, top, t * Z]], .03, .03); castor(k, P, s * X, .092, t * Z, r.range(-PI, PI), .07); }
  for (const y of [y0, top]) for (const t of pair) { tube(k, P.frame, [[-X, y, t * Z], [X, y, t * Z]], .028, .028); tube(k, P.frame, [[t * X, y, -Z], [t * X, y, Z]], .028, .028); }
  k.box(P.steel, [0, y0 - .004, 0], [2 * X - .03, .008, 2 * Z - .03], { r: 0 });
  const wires = k.of('chrome', 0xb4b6b5, { grime: .7 }), nv = Math.max(3, Math.round((top - y0) / .17));
  for (const t of pair) { k.mesh(wires, [[-X, y0, t * Z], [X, y0, t * Z], [X, top, t * Z], [-X, top, t * Z]], Math.round(2 * X / .11), nv, .0065); k.mesh(wires, [[t * X, y0, -Z], [t * X, y0, Z], [t * X, top, Z], [t * X, top, -Z]], Math.round(2 * Z / .11), nv, .0065); }
  k.near(1, () => { for (const s of pair) k.tube(P.grip, [[s * X, top, -Z * .6], [s * X, top, Z * .6]], .04, {}); });
}
function inCart(r, { w, d, h }) {
  const kinds = [[.22, 20, 0xe4e2da], [.24, 21, 0xb35a26], [.21, 23, 0xd9d2b4]], [D, mat, colour] = r.pick(kinds), out = [], x = w - .17, z = d - .17, nx = Math.max(1, Math.floor(x / D)), nz = Math.max(1, Math.floor(z / D));
  for (let level = 0; level < 3; level++) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const y = .15 + D * (.5 + level * .83), keep = r() > .12 + .32 * level;
    const u = (i - (nx - 1) / 2 + (level & 1 ? .25 : 0)) * D * .98, v = (j - (nz - 1) / 2 + (level & 1 ? .25 : 0)) * D * .96;
    if (keep && y + D / 2 < h + .04 && Math.abs(u) + D / 2 < w / 2 - .06 && Math.abs(v) + D / 2 < d / 2 - .06) out.push([u + r.range(-.01, .01), y, v + r.range(-.01, .01), D, colour, mat]);
  }
  return out;
}
// The machine somebody walked behind: a brush under a round deck, two tanks, a squeegee trailing, a handle to steer by
function gymscrub(k) {
  const body = k.of('plastic', 0xffffff, { tint: 1, wear: 1.3, grime: .8 }), lid = k.of('plastic', 0x45474b, { grime: .7 }), P = finishes(k), brush = k.of('terry', 0x6a3a2a, { grime: 1 }), hose = k.of('rubber', 0x2b2b2e, { grime: .8 });
  // the deck and its brush, at the front
  k.at([0, 0, .36], [0], () => {
    turned(k, brush, [[.2, 0], [.235, .012], [.235, .045], [.2, .05]], [0, 0, 0], [0], [28, 18, 10, 8]);
    turned(k, P.black, [[.262, .035], [.272, .05], [.272, .1], [.25, .125], [.1, .14], [.09, .16], [0, .16]], [0, 0, 0], [0], [28, 18, 10, 8]);
    k.near(2, () => turned(k, P.steel, [[.07, 0], [.06, .07], [0, .075]], [0, .155, -.02], [0], [16, 10, 8]));
  });
  // the tanks: the lower for the dirty water, the upper with its lid
  const row = (y, w, d, corner, z = -.06) => ({ y, w, d, corner, z });
  k.loft(body, [row(.17, .42, .56, .09), row(.21, .5, .66, .11), row(.55, .52, .68, .12), row(.62, .5, .64, .13)], { r: .012 });
  k.loft(body, [row(.625, .46, .56, .13, -.08), row(.76, .45, .52, .13, -.1), row(.8, .38, .44, .12, -.11)], { r: .012 });
  k.near(2, () => { turned(k, lid, [[.085, 0], [.082, .022], [.06, .028], [0, .028]], [0, .8, -.04], [0], [20, 14, 8]); k.box(lid, [0, .627, -.06], [.525, .012, .69], { r: .004, corner: .12 }); });
  // the wheels it is pushed along on
  for (const s of pair) k.at([s * .285, .13, -.2], [0, 0, -s * PI / 2], () => { turned(k, P.rubber, [[.06, -.035], [.122, -.035], [.13, -.022], [.13, .022], [.122, .035], [.06, .035]], [0, 0, 0], [0], [24, 14, 10, 8]); turned(k, P.steel, [[.065, .03], [.05, .038], [.018, .04], [.018, .055], [0, .055]], [0, 0, 0], [0], [16, 10, 8]); });
  tube(k, P.frame, [[-.25, .13, -.2], [.25, .13, -.2]], .04, .04);
  // the squeegee behind: a curved bar, a rubber blade under it, two arms to hang it by
  const bow = (x) => -.57 - .075 * (1 - (x / .38) ** 2);
  const curveX = [-.38, -.26, -.13, 0, .13, .26, .38];
  k.tube(P.steel, curveX.map((x) => [x, .07, bow(x)]), .04, { section: [.035, .045, .006], up: [0, 1, 0] });
  k.tube(P.rubber, curveX.map((x) => [x * 1.02, .024, bow(x) - .006]), .04, { section: [.008, .048, .002], up: [0, 1, 0] });
  for (const s of pair) { tube(k, P.frame, [[s * .14, .2, -.36], [s * .2, .085, bow(.2) + .012]], .028, .028, { up: [1, 0, 0] }); k.near(1, () => k.wheel({ tyre: P.rubber, hub: P.black }, [s * .4, .04, bow(.38)], .06, .02)); }
  if (k.lod < 2) k.cable(hose, [[0, .09, bow(0)], [.03, .26, -.6], [.14, .48, -.47], [.16, .56, -.4]], .045);
  // the handle: two tubes up and back, the bar across with its grips and triggers, the panel
  for (const s of pair) k.tube(P.chrome, [[s * .18, .55, -.36], [s * .2, .9, -.56, .1], [s * .23, 1.06, -.62]], .032, {});
  k.at([0, 1.06, -.62], [0], () => {
    k.tube(P.chrome, [[-.31, 0, 0], [.31, 0, 0]], .03, {});
    for (const s of pair) { k.tube(P.grip, [[s * .24, 0, 0], [s * .36, 0, 0]], .042, {}); k.near(1, () => k.tube(P.chrome, [[s * .21, -.005, .02], [s * .29, -.012, .065, .02], [s * .34, -.008, .05]], .012, {})); }
    k.box(lid, [0, -.035, .035], [.26, .09, .075], { r: .02 });
    k.near(1, () => { turned(k, k.of('gloss', 0x9c2a20), [[.018, 0], [.016, .014], [0, .016]], [.07, .01, .035], [0], [14, 10]); for (let i = 0; i < 3; i++) k.box(P.black, [-.08 + i * .04, .0115, .035], [.025, .004, .035], { r: .0015 }); });
  });
  // the lead, wound on two hooks under the bar
  k.near(1, () => { const flex = k.of('rubber', 0xb05a20, { grime: .7 }); for (const s of [0, 1, 2]) k.tube(flex, Array.from({ length: 14 }, (_, i) => { const a = i / 14 * 2 * PI; return [Math.cos(a) * (.12 + s * .006), .82 + Math.sin(a) * (.13 - s * .007), -.5 - .02 * s - .05 * Math.sin(a)]; }), .012, { closed: true, ends: false }); });
}

// ------------------------------------------------------------------------------------------------ what lies about in every room, and in the gym
// A training shoe of its time: a thick rubber sole with a rand, a padded collar, laces, two stripes. 0 stands, 1 lies on its side
function shoe(k, { shape }) {
  const upper = k.of('vinyl', 0xffffff, { tint: 1, wear: 1.7, grime: .8, gloss: -.3 }), accent = k.of('vinyl', 0xffffff, { tint: 2, wear: 1.5, grime: .5 }), sole = k.of('rubber', 0xc9c6ba, { grime: 1, wear: 1.5 }), tread = k.of('rubber', 0x4a4a4d, { grime: 1 }), lace = k.of('canvas', 0xd6d3c6, { grime: .8 }), dark = k.of('dark', 0x141414);
  const draw = () => {
    // the outline of the foot, seen from above: toe to +z
    const foot = (q) => poly(k, [[0, .142, .04], [.038 * q, .13, .045], [.052 * q, .08, .06], [.047 * q, .02, .08], [.038 * q, -.04, .06], [.044 * q, -.1, .04], [.034 * q, -.138, .03], [-.034 * q, -.138, .03], [-.044 * q, -.1, .04], [-.04 * q, -.04, .06], [-.05 * q, .02, .08], [-.052 * q, .08, .06], [-.035 * q, .128, .045]].map(([x, z, r]) => [x, -z, r]));
    k.lying([0, .004, 0], () => k.extrude(tread, foot(1.02), .008, { r: .002 }));
    k.lying([0, .019, 0], () => k.extrude(sole, foot(1.05), .022, { r: k.lod ? 0 : .006 }));
    // the upper, a skin over sections from the heel to the toe
    const sec = (z, w, h, x = 0) => ({ y: -z, w, d: h, z: .028 + h / 2, x, corner: Math.min(w, h) * .46 });
    k.lying([0, 0, 0], () => k.loft(upper, [sec(.138, .045, .02), sec(.12, .085, .036), sec(.08, .1, .046), sec(.035, .095, .058), sec(-.005, .088, .082), sec(-.05, .084, .09), sec(-.1, .088, .078), sec(-.128, .072, .074), sec(-.137, .045, .05)].reverse(), { r: .004 }));
    // the opening, its collar, the tongue
    const n = [18, 12, 8, 6][k.lod], ring = (rx, rz, y) => Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI; return [Math.sin(a) * rx, y - .007 * Math.cos(a), -.075 + Math.cos(a) * rz]; });
    k.lying([0, .1095, -.075], () => k.extrude(dark, circle(k, .046, 0, 0, .064), .006, { r: 0 }));
    k.tube(accent, ring(.028, .038, .1085), .014, { closed: true, ends: false });
    k.near(1, () => k.box(upper, [0, .11, -.018], [.042, .009, .052], { r: .004, corner: .012, turn: [0, -.5] }));
    // the laces over the instep
    k.near(1, () => {
      const top = (z) => .028 + (z > .035 ? .047 + (.035 - z) * .26 : z > -.005 ? .058 + (.035 - z) * .6 : .083);
      for (let i = 0; i < 4; i++) { const z = .05 - i * .018; for (const s of pair) k.tube(lace, [[s * .027, top(z) - .003, z], [0, top(z - .006) + .0035, z - .008], [-s * .027, top(z - .016) - .003, z - .016]], .0045, { ends: false }); }
      for (const s of pair) k.cable(lace, [[0, top(-.004) + .004, -.006], [s * .03, top(0) + .006, .012], [s * .056, .06, .0], [s * .064, .035, -.015]], .0042);
    });
    // two stripes down each side, and the patch on the heel
    k.near(2, () => { for (const s of pair) for (const d of [-.004, .026]) k.tube(accent, [[s * .0445, .034, d - .045], [s * .046, .05, d - .018], [s * .0435, .075, d - .002]], .011, { section: [.012, .0026, .0008], up: [s, 0, 0] }); });
    k.near(2, () => k.box(accent, [0, .068, -.1345], [.04, .045, .008], { r: .003 }));
  };
  if (shape) k.at([0, .066, 0], [0, 0, PI / 2], () => k.at([0, -.058, 0], draw)); else draw();
}
// One moulding, a square foot, a band that shines, scuffed all the way up
function cone(k, { r }) {
  const c = k.of('plastic', 0xffffff, { tint: 1, wear: 2, grime: .8 }), band = k.of('gloss', 0xd9d8d0, { wear: 2, grime: .7 }), lean = r.range(-.02, .02);
  k.box(c, [0, .011, 0], [.232, .022, .232], { r: .008, corner: .028 });
  k.at([0, .02, 0], [0, lean], () => {
    const R = (y) => .083 - (y / .3) * .06;
    k.lathe(c, [[.088, 0], [R(.012), .012, .012], [R(.12), .12], [R(.12), .12], [R(.3), .3, .004], [.017, .302], [.015, .282]]);
    k.lathe(band, [[R(.14) + .0012, .14], [R(.195) + .0012, .195]]);
  });
}
// Cast in one: a ball with a flat to stand on and a handle over it
function kettlebell(k, { r }) {
  const iron = k.of('powder', 0xffffff, { tint: 1, wear: 2, grime: .7 }), bare = k.of('cast', 0x6f7072, { wear: 1.5 }), turn = r.range(-.4, .4);
  k.at([0, 0, 0], [turn], () => {
    k.lathe(iron, [[0, .002], [.052, 0, .004], [.076, .016, .012], [.095, .052, .03], [.1, .09, .05], [.09, .132, .03], [.066, .16, .02], [.036, .173, .012], [0, .176]]);
    k.tube(iron, [[-.062, .15, 0], [-.074, .222, 0, .035], [-.055, .262, 0, .03], [.055, .262, 0, .03], [.074, .222, 0, .035], [.062, .15, 0]], .034, {});
    k.near(1, () => { k.tube(bare, [[-.038, .262, 0], [.038, .262, 0]], .0355, { ends: false }); });
  });
}
// A skipping rope thrown down: the cord lying in loops, a wooden handle at either end
function skipping(k, { shape, r }) {
  const cord = shape ? k.of('rubber', 0xffffff, { tint: 1, grime: .8 }) : k.of('canvas', 0xc9bfa2, { grime: .9, wear: 1.4 }), grip = k.of('varnish', 0xb8905c, { wear: 1.8 }), ferrule = k.of('chrome', 0xaeb0b0);
  const wob = () => r.range(-.025, .025), ends = [[-.3, .12, r.range(-.4, .4)], [.28, -.11, r.range(2.6, 3.6)]];
  const path = [[ends[0][0] + .07 * Math.cos(ends[0][2]), ends[0][1] - .07 * Math.sin(ends[0][2])], [-.16 + wob(), .15 + wob()], [-.01 + wob(), .1 + wob()], [.03 + wob(), -.06 + wob()], [-.09 + wob(), -.14 + wob()], [-.2 + wob(), -.05 + wob()], [-.08 + wob(), .03 + wob()], [.14 + wob(), .12 + wob()], [.28 + wob(), .09 + wob()], [.25 + wob(), -.02 + wob()], [ends[1][0] + .07 * Math.cos(ends[1][2]), ends[1][1] - .07 * Math.sin(ends[1][2])]];
  k.cable(cord, path.map(([x, z], i) => [x, i === 0 || i === path.length - 1 ? .015 : .0046 + (i === 5 || i === 6 ? .0065 : 0), z]), .0092);
  for (const [x, z, a] of ends) k.at([x, .0155, z], [a, 0, -PI / 2], () => {
    turned(k, grip, [[0, -.065], [.011, -.064], [.0155, -.052], [.011, 0], [.0135, .05], [.0145, .062], [0, .064]], [0, 0, 0], [0], [14, 10, 8, 6]);
    k.near(1, () => turned(k, ferrule, [[.0148, .048], [.015, .066], [.006, .068]], [0, 0, 0], [0], [14, 10]));
  });
}

export const HALL = {
  gymstack: { size: [1.62, 1.04, .8], shapes: 2, dress: (r) => [r.pick(BEECH), r.pick([0x6f7478, 0x3a3d40])], make: gymstack },
  gymrack: { size: [1.54, 1.1, .52], dress: (r) => [r.pick([0x8f9496, 0x34467a, 0x8c2b24]), 0x333437], make: gymrack, balls: ballsOf },
  vault: { size: [1.46, 1.09, .92], dress: (r) => [r.pick(BEECH), r.pick(SUEDE)], make: vault },
  gymhorse: { size: [1.68, 1.24, .76], dress: (r) => [r.pick([0x6a3c24, 0x4a2c1c, 0x7a4a2a]), r.pick([0x6f7478, 0x35373a])], make: gymhorse },
  box: { size: [1, .77, .86], shapes: 2, dress: (r) => [r.pick([0x34507a, 0x7c2f2a, 0x2c3a5a])], make: box },
  beam: { size: [3.94, .96, .72], dress: (r) => [r.pick([0x3a4c6c, 0x8c8f8c, 0x6a2c28]), 0x333437], make: beam },
  mats: { size: [2.12, .6, 1.52], shapes: 2, dress: (r) => [r.pick([0x2a4a82, 0x2c5a48, 0x7c302c]), r.pick([0x7c302c, 0x2a4a82, 0x8a7a2c])], make: mats },
  goal: { size: (w, d, h) => [w, h + .03, d], sized: true, make: goal },
  hoop: { size: [-.61, -.17, -.3, .61, 1.05, .28], make: hoop },
  bat: { size: [-.05, 0, -.45, .05, .07, .45], shapes: 3, dress: (r) => [r.pick([0x34363a, 0x8c8f90, 0x2c4c7c])], make: bat },
  racket: { size: [-.14, 0, -.34, .14, .035, .37], shapes: 2, dress: (r) => [r.pick([0x9c302a, 0x2c2f34, 0x2f5a8c, 0xa88a2c])], make: racket },
  paddle: { size: [-.09, 0, -.14, .09, .022, .13], make: paddle },
  javelin: { size: [.05, 2.31, .05], dress: (r) => [r.pick([0xc4c3b8, 0x9c342a, 0x2f5a8c])], make: javelin },
  hurdle: { size: [-.51, 0, -.17, .51, .82, .31], shapes: 2, dress: (r) => [r.pick([0x9c3228, 0x2f5a86, 0x2c2e31, 0xa8881e]), 0x333437], make: hurdle },
  cart: { size: (w, d, h) => [w + .03, h, d + .05], sized: true, dress: (r) => [r.pick([0x8f9496, 0x34467a, 0x35373a]), 0x333437], make: cart, balls: inCart },
  gymscrub: { size: [-.42, 0, -.7, .42, 1.1, .65], dress: (r) => [r.pick([0xb08a24, 0x2f5a86, 0x7c8280, 0x9c2e28])], make: gymscrub },
  shoe: { size: [-.16, 0, -.15, .09, .13, .15], shapes: 2, dress: (r) => [r.pick([0xc9c7bd, 0x2f3033, 0x8c3a32, 0x3a5a86]), r.pick([0xa04a32, 0x2c2e31, 0x35507a, 0xc9c7bd])], make: shoe },
  cone: { size: [-.118, 0, -.118, .118, .33, .118], dress: (r) => [r.pick([0xbd5428, 0xbd5428, 0xb2a52e])], make: cone },
  kettlebell: { size: [-.11, 0, -.11, .11, .28, .11], dress: (r) => [r.pick([0x2b2d30, 0x2b2d30, 0x74302a, 0x2c4670])], make: kettlebell },
  skipping: { size: [-.38, 0, -.2, .38, .035, .2], shapes: 2, dress: (r) => [r.pick([0x9c3228, 0x2f4f86, 0x2c2e31])], make: skipping },
};
// (the mall's cleaner's machine is the same one)
HALL.scrubber = HALL.gymscrub;
