// Crafted props (docs/models.md): the weight room's. The machines are put together out of the same parts (craft-gymkit.js).
// Each faces +z, the side the room is on; its measure is that of the cells it stands in (arch-sports.js, KIT).
import { poly } from './kit.js';
import { PI, pair, FRAMES, HIDES, PLATE, finishes, turned, tube, foot, cap, bolt, gusset, pad, roller, grip, disc, load, barbell, peg, pulley, wire, stack } from './craft-gymkit.js';

const dress = (r) => [r.pick(FRAMES), r.pick(HIDES)];
// a saddle a bar rests in, on the face of an upright that looks towards +z (or -z: s)
function hook(k, P, x, y, z, s = 1) {
  if (k.lod > 2) return;
  k.box(P.frame, [x, y - .02, z + s * .005], [.07, .13, .01], { r: 0 });
  k.at([x, y, z], [-PI / 2], () => k.sheet(P.steel, [[s * .008, .05], [s * .008, -.028], [s * .062, -.028], [s * .078, .012]], .056, .009, { r: 0 }));
  k.near(0, () => { k.box(P.black, [x, y - .02, z + s * .038], [.058, .008, .046], { r: .003 }); for (const q of pair) bolt(k, P, [x + q * .022, y - .06, z + s * .01], [s > 0 ? 0 : PI], .012); });
}
// holes for pins up the face of an upright, facing +z (or -z)
function holes(k, P, x, y0, y1, z, step = .08, s = 1) { k.near(0, () => { for (let y = y0; y <= y1; y += step) k.box(P.dark, [x, y, z + s * .0006], [.017, .017, .0012], { r: 0, up: 'z' }); }); }

// ------------------------------------------------------------------------------------------------ the bench and its rack
function press(k, { shape, r }) {
  const P = finishes(k), incline = shape === 1, X = .57, uz = -.44, top = incline ? 1.24 : 1.14, rest = incline ? 1.15 : 1.05;
  const spare = r.pick([[], [15], [10, 5], [20], [10]]), spare2 = r.pick([[], [10], [5], [15, 10]]), pairs = r.pick([[20], [20, 10], [15], [20, 20], []]);
  for (const s of pair) {
    const x = s * X;
    // the upright, on a runner with a strut behind it
    tube(k, P.frame, [[x, .07, uz], [x, top, uz]], .05, .075); cap(k, P, [x, top + .006, uz], [.055, .012, .08]);
    tube(k, P.frame, [[x, .044, -.68], [x, .044, .1]], .062, .055); foot(k, P, x, -.65, .09, .08); foot(k, P, x, .07, .09, .08);
    for (const z of [-.685, .108]) cap(k, P, [x, .044, z], [.068, .06, .012]);
    tube(k, P.frame, [[x, .06, -.64], [x, .52, uz - .035]], .045, .045, { up: [1, 0, 0] });
    gusset(k, P, [x - s * .034, .07, uz + .036], [s * PI / 2, 0, 0], .1, .1);
    gusset(k, P, [x + s * .034, .07, uz - .038], [-s * PI / 2, 0, 0], .1, .1);
    hook(k, P, x, rest, uz + .037); hook(k, P, x, rest - .3, uz + .037);
    holes(k, P, x, rest - .22, rest - .05, uz + .0375);
    k.near(1, () => bolt(k, P, [x + s * .026, .47, uz], [s * PI / 2]));
    peg(k, P, x + s * .025, .46, uz, s, (s > 0 ? spare : spare2).map((w) => PLATE[w]), .16);
  }
  // across at the back, and the spine of the bench from it to its own leg
  tube(k, P.frame, [[-X, .2, uz], [X, .2, uz]], .06, .045);
  tube(k, P.frame, [[0, .31, uz - .03], [0, .31, .6]], .055, .075); cap(k, P, [0, .31, .607], [.06, .08, .012]);
  tube(k, P.frame, [[0, .2, uz], [0, .29, uz]], .052, .052);
  for (const s of pair) gusset(k, P, [s * .03, .235, uz + .005], [s > 0 ? 0 : PI, 0, 0], .09, .07);
  tube(k, P.frame, [[0, .05, .55], [0, .29, .55]], .07, .05);
  tube(k, P.frame, [[-.24, .038, .55], [.24, .038, .55]], .06, .045);
  for (const s of pair) { cap(k, P, [s * .246, .038, .55], [.012, .05, .065]); foot(k, P, s * .2, .55, .07, .075, 0, .016); bolt(k, P, [s * .02, .063, .575], [0, -PI / 2], .014); }
  gusset(k, P, [0, .06, .52], [PI / 2, 0, 0], .1, .11);
  if (incline) {
    // a seat, and the back of it raised: a ladder of notches holds it
    pad(k, P, [0, .452, .45], [.3, .065, .3], [0, .1]);
    k.box(P.frame, [0, .38, .45], [.16, .05, .16], { r: .004 });
    const a = .52, cz = -.07, cy = .63;
    pad(k, P, [0, cy, cz], [.29, .065, .82], [0, -a]);
    tube(k, P.frame, [[0, cy - .05 - Math.sin(a) * .3, cz + Math.cos(a) * .3], [0, cy - .05 + Math.sin(a) * .3, cz - Math.cos(a) * .3]], .045, .04);
    tube(k, P.frame, [[0, .34, -.3], [0, cy + .08, cz - .17]], .045, .036, { up: [1, 0, 0] });
    k.near(1, () => { for (const s of pair) bolt(k, P, [s * .024, cy + .05, cz - .16], [s * PI / 2], .016); });
  } else {
    for (const z of [-.24, .4]) { k.box(P.frame, [0, .356, z], [.19, .014, .08], { r: .003 }); k.near(1, () => { for (const s of pair) bolt(k, P, [s * .07, .349, z], [0, PI / 2], .013); }); }
    k.box(P.frame, [0, .38, -.24], [.06, .045, .06], { r: .003 }); k.box(P.frame, [0, .38, .4], [.06, .045, .06], { r: .003 });
    pad(k, P, [0, .446, .08], [.29, .068, 1.2], [0], { corner: .055 });
  }
  // the bar on its hooks
  barbell(k, P, [0, rest + .004, uz + .09], .66, .33, pairs.map((w) => PLATE[w]));
}

// ------------------------------------------------------------------------------------------------ the sled that goes up at 45 degrees
function legpress(k, { r }) {
  const P = finishes(k), X = .41, n = [r.int(1, 3), r.int(0, 3)], t = r.range(.55, .7);
  // where along the rails: q 0 at the foot, 1 at the top
  const A = [.19, .28], B = [-.82, 1.29], at = (q) => [A[0] + (B[0] - A[0]) * q, A[1] + (B[1] - A[1]) * q];   // [z, y]
  for (const s of pair) {
    tube(k, P.frame, [[s * X, .05, -.93], [s * X, .05, .95]], .055, .08); for (const z of [-.938, .958]) cap(k, P, [s * X, .05, z], [.062, .086, .012]);
    foot(k, P, s * X, -.86, .09, .09, 0, .012); foot(k, P, s * X, .86, .09, .09, 0, .012);
    // the tower behind, and the leg in front that the rails start from
    tube(k, P.frame, [[s * X, .08, -.84], [s * X, 1.3, -.84]], .055, .065); cap(k, P, [s * X, 1.306, -.84], [.062, .012, .072]);
    tube(k, P.frame, [[s * X, .08, .2], [s * X, .28, .2]], .055, .065);
    tube(k, P.frame, [[s * X, .27, .23], [s * X, 1.27, -.83]], .05, .05, { up: [1, 0, 0] });
    gusset(k, P, [s * (X + .029), .09, -.8], [s * PI / 2, 0, 0], .13, .13);
    gusset(k, P, [s * (X - .029), .09, .165], [-s * PI / 2, 0, 0], .1, .1);
    for (const q of [0, 1]) { const [z, y] = at(q); k.box(P.frame, [s * (.27 + (X - .27) / 2), y, z + .0006 * s], [X - .27 + .06, .06, .05], { r: .006 }); k.near(1, () => bolt(k, P, [s * (X + .029), y, z], [s * PI / 2])); }
    k.tube(P.chrome, [[s * .27, at(0)[1], at(0)[0]], [s * .27, at(1)[1], at(1)[0]]], .045, {});
    // the hand grips, and the catch that holds the sled when it is let go of
    tube(k, P.frame, [[s * .3, .25, .56], [s * .3, .44, .6, .06], [s * .3, .46, .42]], .032, .032, { up: [1, 0, 0], oval: true });
    grip(k, P, [s * .3, .459, .5], [s * .3, .46, .36]);
    const [cz, cy] = at(t - .24);
    tube(k, P.frame, [[s * .325, cy - .02, cz], [s * .36, cy + .12, cz + .12]], .02, .02, { up: [0, 1, 0], oval: true }); grip(k, P, [s * .354, cy + .096, cz + .1], [s * .372, cy + .17, cz + .165], .03);
  }
  for (const z of [-.86, -.2]) tube(k, P.frame, [[-X, .05, z], [X, .05, z]], .055, .07);
  tube(k, P.frame, [[-X, 1.28, -.84], [X, 1.28, -.84]], .055, .055);
  tube(k, P.frame, [[-X, .2, .2], [X, .2, .2]], .05, .05);
  // the sled: two bearings on each rail, a frame between them, the plate for the feet and a horn for the discs on either side
  const [sz, sy] = at(t), lean = PI / 4;
  for (const s of pair) {
    k.near(2, () => { for (const d of [-.17, .17]) { const [z, y] = at(t + d * .7); turned(k, P.black, [[.024, -.05], [.038, -.05], [.042, -.044], [.042, .044], [.038, .05], [.024, .05]], [s * .27, y, z], [0, -lean], [12, 8, 6]); } });
    const [z0, y0] = at(t - .15), [z1, y1] = at(t + .15);
    tube(k, P.frame, [[s * .27, y0 + .045, z0 + .045], [s * .27, y1 + .045, z1 + .045]], .05, .04, { up: [1, 0, 0] });
    tube(k, P.frame, [[s * .256, sy + .045, sz + .045], [s * .49, sy + .045, sz + .045]], .058, .058);
    k.tube(P.chrome, [[s * .49, sy + .045, sz + .045], [s * .72, sy + .048, sz + .045]], .049, {});
    k.tube(P.chrome, [[s * .495, sy + .045, sz + .045], [s * .51, sy + .045, sz + .045]], .075, {});
    const c = n[s > 0 ? 0 : 1];
    if (c) load(k, P, s * .512, sy + .046, sz + .045, s, Array.from({ length: c }, (_, i) => PLATE[i ? 15 : 20]));
  }
  tube(k, P.frame, [[-.248, sy + .045, sz + .045], [.248, sy + .045, sz + .045]], .052, .052);
  // the plate for the feet, square across the rails, facing down to the seat, ribbed so that a shoe does not slide
  k.at([0, sy - .006, sz + .1], [0, lean], () => {
    k.box(P.steel, [0, .03, 0], [.66, .5, .014], { r: .004, up: 'z', corner: .03 });
    k.near(1, () => { for (let i = 0; i < 9; i++) k.box(P.black, [0, -.17 + i * .05, .0105], [.6, .016, .008], { r: 0 }); });
    k.box(P.frame, [0, -.225, .028], [.66, .026, .05], { r: .006 });
    k.near(1, () => { for (const x of pair) for (const y of pair) bolt(k, P, [x * .29, .03 + y * .21, .007], [0], .017); });
    for (const x of pair) k.box(P.frame, [x * .2, .03, -.028], [.045, .42, .04], { r: .004 });
  });
  // the seat, and the back that is lain against
  pad(k, P, [0, .335, .43], [.42, .08, .32], [0, .13]);
  pad(k, P, [0, .55, .76], [.38, .075, .6], [0, -.66], { corner: .08 });
  tube(k, P.frame, [[0, .28, .5], [0, .72, 1.02]], .06, .06, { up: [1, 0, 0] });
  k.box(P.frame, [0, .275, .43], [.2, .035, .22], { r: .004 });
  tube(k, P.frame, [[0, .07, .46], [0, .27, .46]], .07, .07);
  tube(k, P.frame, [[0, .07, .9], [0, .66, .9]], .05, .05); tube(k, P.frame, [[-X, .05, .9], [X, .05, .9]], .055, .06);
}

// ------------------------------------------------------------------------------------------------ the rack a man stands in
function squat(k, { r }) {
  const P = finishes(k), X = .56, Z = .47, H = 2.25, y = r.pick([1.02, 1.34, 1.34, 1.52]), pairs = r.pick([[20], [20, 10], [20, 20], [], [15, 5]]), spares = [0, 1, 2, 3].map(() => r.pick([[], [20], [15], [10, 5], [5], []]));
  for (const s of pair) {
    for (const t of pair) {
      tube(k, P.frame, [[s * X, .06, t * Z], [s * X, H, t * Z]], .06, .06); cap(k, P, [s * X, H + .006, t * Z], [.066, .012, .066]);
      foot(k, P, s * X, t * .66, .1, .1, 0, .014);
    }
    tube(k, P.frame, [[s * X, .046, -.7], [s * X, .046, .7]], .06, .065); for (const t of pair) cap(k, P, [s * X, .046, t * .708], [.066, .07, .012]);
    tube(k, P.frame, [[s * X, H - .05, -Z], [s * X, H - .05, Z]], .05, .06);
    for (const t of pair) {
      gusset(k, P, [s * (X + .031), .078, t * (Z + .028)], [t > 0 ? -PI / 2 : PI / 2, 0, 0], .11, .11);
      gusset(k, P, [s * (X + .031), H - .08, t * (Z - .028)], [t > 0 ? PI / 2 : -PI / 2, 0, PI], .1, .1);
    }
    // (the front uprights are drilled from top to bottom, and the bar sits in cups on their inner side)
    holes(k, P, s * X, .5, 1.96, Z + .0305, .09);
    holes(k, P, s * X, .5, 1.96, Z - .0305, .09, -1);
    hook(k, P, s * X, y, Z - .032, -1);
    // the bar that catches it, right through, held by a pin with a ring to it
    k.tube(P.chrome, [[s * X, .78, -Z - .07], [s * X, .78, Z + .1]], .034, {});
    k.near(1, () => { k.tube(P.bolt, [[s * (X - .024), .78, Z + .075], [s * (X + .024), .78, Z + .075]], .009, {}); k.coil(P.chrome, [[s * (X + .024), .768, Z + .075], [s * (X + .024), .74, Z + .09], [s * (X + .03), .766, Z + .1]], .004, .012, .05); k.box(P.black, [s * X, .78, -Z - .075], [.05, .05, .012], { r: .006 }); });
    for (const t of [0, 1]) peg(k, P, s * (X + .028), [.42, .95][t], -Z, s, spares[(s > 0 ? 2 : 0) + t].map((w) => PLATE[w]), .17);
  }
  for (const h of [.14, H - .05, 1.55]) tube(k, P.frame, [[-X, h, -Z], [X, h, -Z]], .06, .06);
  // the bar to hang from, over the front
  tube(k, P.frame, [[-X, H - .05, Z], [X, H - .05, Z]], .06, .06);
  k.tube(P.chrome, [[-X, H - .14, Z + .06], [X, H - .14, Z + .06]], .032, {}); for (const s of pair) { k.tube(P.knurl, [[s * .24, H - .14, Z + .06], [s * .42, H - .14, Z + .06]], .037, { ends: false }); tube(k, P.frame, [[s * X, H - .06, Z], [s * X, H - .14, Z + .06]], .03, .03, { up: [1, 0, 0] }); }
  barbell(k, P, [0, y + .004, Z - .095], .66, .25, pairs.map((w) => PLATE[w]));
}

// ------------------------------------------------------------------------------------------------ a column of weights to each hand
function cable(k, { shape, r }) {
  const P = finishes(k), X = .52, H = 2.19, n = 11 + shape * 3;
  const at = [r.range(.55, 1.75), r.range(.55, 1.75)], picks = [r.int(2, 8), r.int(2, 8)];
  for (const s of pair) {
    const x = s * X;
    for (const o of pair) { tube(k, P.frame, [[x + o * .185, .06, -.2], [x + o * .185, H, -.2]], .05, .05); cap(k, P, [x + o * .185, H + .006, -.2], [.056, .012, .056]); }
    // the foot of it: a plate under the weights and two legs that reach forward
    k.box(P.frame, [x, .065, -.194], [.44, .03, .2], { r: .006 });
    for (const o of pair) { tube(k, P.frame, [[x + o * .185, .042, -.3], [x + o * .185, .042, .4]], .055, .055); cap(k, P, [x + o * .185, .042, .408], [.062, .062, .012]); foot(k, P, x + o * .185, .36, .09, .09, 0, .015); foot(k, P, x + o * .185, -.26, .09, .09, 0, .015); if (o === -s) gusset(k, P, [x + o * .214, .07, -.171], [-PI / 2 * o, 0, 0], .12, .12); }
    // what stands between the weights and whoever is behind
    k.box(P.frame, [x, .42, -.275], [.32, .62, .006], { r: 0 }); k.near(0, () => { for (const o of pair) for (const h of [.15, .69]) bolt(k, P, [x + o * .145, h, -.2785], [PI], .016); });
    tube(k, P.frame, [[x - .185, 1.58, -.2], [x + .185, 1.58, -.2]], .045, .045);
    const eye = stack(k, P, [x, .08, -.2], n, 1.56, picks[s > 0 ? 0 : 1]);
    // the track that the pulley slides on, inside the column so that the weights can be seen, drilled for its pin
    const tx = x - s * .25, z = -.11, h = at[s > 0 ? 0 : 1];
    k.tube(P.chrome, [[tx, .1, z], [tx, H - .1, z]], .05, {});
    for (const a of [.11, H - .11]) tube(k, P.frame, [[x - s * .185, a, -.2], [tx, a, z]], .045, .045);
    holes(k, P, tx, .3, H - .25, z + .025, .1);
    k.box(P.frame, [tx, h, z], [.085, .16, .085], { r: .012 });
    k.near(1, () => k.lathe(P.black, [[0, 0], [.012, 0, .003], [.026, .008, .004], [.024, .03, .004], [.012, .036]], { at: [tx + s * .042, h, z], turn: [0, 0, -s * PI / 2] }));
    pulley(k, P, [tx, h - .02, z + .11], .09, [PI]);
    tube(k, P.frame, [[tx, h - .02, z + .04], [tx, h - .02, z + .07]], .03, .03, { up: [0, 1, 0] });
    // the cable: up from the stack, over at the top, across to the track, down to the carriage and through its pulley to a handle
    pulley(k, P, [x, H - .09, -.17], .09); pulley(k, P, [tx, H - .09, -.02], .08);
    wire(k, P, [[x, eye - .02, -.2], [x, H - .07, -.2]]);
    wire(k, P, [[x, H - .07, -.2], [x, H - .04, -.17], [tx, H - .045, -.03], [tx, H - .08, .015], [tx, h + .02, z + .156]]);
    const hy = h - .28;
    wire(k, P, [[tx, h - .06, z + .155], [tx + s * .002, hy + .1, z + .16]]);
    k.near(1, () => k.drum(P.black, [tx + s * .002, hy + .09, z + .16], .03, .045, { r: .006 }));
    k.tube(P.chrome, [[tx - .065, hy - .03, z + .16], [tx - .02, hy + .095, z + .16, .02], [tx + .02, hy + .095, z + .16, .02], [tx + .065, hy - .03, z + .16]], .01, {});
    grip(k, P, [tx - .07, hy - .03, z + .16], [tx + .07, hy - .03, z + .16], .034);
    k.tube(P.frame, [[x, H - .03, -.2], [tx, H - .03, z]], .05, { section: [.05, .03, .004] });
  }
  tube(k, P.frame, [[-X - .19, H - .03, -.21], [X + .19, H - .03, -.21]], .05, .075);
  for (const s of pair) { tube(k, P.frame, [[s * .16, H - .03, -.19], [s * .16, H - .06, .03, .05], [s * .16, H - .19, .04]], .028, .028, { up: [1, 0, 0], oval: true }); grip(k, P, [s * .16, H - .1, .033], [s * .16, H - .19, .04], .036); }
  k.tube(P.chrome, [[-.16, H - .185, .04], [.16, H - .185, .04]], .03, {});
  k.near(1, () => k.box(P.steel, [0, H - .03, -.1722], [.2, .045, .0016], { r: 0 }));
}

// ------------------------------------------------------------------------------------------------ the bar that is pulled down
function pulldown(k, { r }) {
  const P = finishes(k), cz = -.52, H = 2.08, n = 16, pick = r.int(3, 10), bar = r.range(1.74, 1.86), skew = r.range(-.14, .14);
  // the foot: a cross at the back under the column, a spine forward, a cross under the seat
  tube(k, P.frame, [[-.42, .045, cz], [.42, .045, cz]], .08, .06); tube(k, P.frame, [[0, .045, cz], [0, .045, .56]], .065, .06); tube(k, P.frame, [[-.3, .045, .54], [.3, .045, .54]], .07, .06);
  for (const [x, z] of [[-.39, cz], [.39, cz], [-.27, .54], [.27, .54]]) { foot(k, P, x, z, .1, .1, 0, .016); cap(k, P, [x * 1.082 + (z > 0 ? x * .04 : 0), .045, z], [.012, .068, .088]); }
  for (const s of pair) {
    tube(k, P.frame, [[s * .19, .07, cz], [s * .19, H, cz]], .05, .06); cap(k, P, [s * .19, H + .006, cz], [.056, .012, .066]);
    gusset(k, P, [s * .215, .075, cz], [s > 0 ? 0 : PI, 0, 0], .14, .14);
    k.near(1, () => bolt(k, P, [s * .216, H - .06, cz], [s * PI / 2]));
  }
  k.box(P.frame, [0, .085, cz], [.34, .02, .15], { r: .004 });
  const eye = stack(k, P, [0, .09, cz], n, H - .12, pick);
  k.box(P.frame, [0, .9, cz - .07], [.34, 1.5, .006], { r: .002 }); k.near(1, () => { for (const s of pair) for (const h of [.22, 1.55]) bolt(k, P, [s * .15, h, cz - .0735], [PI], .016); });
  tube(k, P.frame, [[-.19, H - .1, cz], [.19, H - .1, cz]], .05, .06);
  // the boom out over the seat
  tube(k, P.frame, [[0, H - .025, cz - .1], [0, H - .025, .2]], .06, .08);
  tube(k, P.frame, [[0, H - .09, cz], [0, H - .06, cz]], .06, .06);
  tube(k, P.frame, [[0, H - .42, cz + .02], [0, H - .06, cz + .34]], .045, .045, { up: [1, 0, 0] }); tube(k, P.frame, [[-.19, H - .42, cz], [.19, H - .42, cz]], .05, .05);
  pulley(k, P, [0, H - .11, cz + .055], .11); pulley(k, P, [0, H - .11, .16], .11);
  wire(k, P, [[0, eye - .02, cz], [0, H - .13, cz + .001]]);
  wire(k, P, [[0, H - .11, cz], [0, H - .056, cz + .056], [0, H - .056, .16], [0, H - .1, .215], [0, bar + .09, .216]]);
  // the lat bar: a swivel, long and straight, its ends bent down
  k.drum(P.black, [0, bar + .07, .216], .034, .05, { r: .006 }); k.tube(P.chrome, [[0, bar + .02, .216], [0, bar + .075, .216]], .012, {});
  k.at([0, bar, .216], [skew, 0, skew * .25], () => {
    k.tube(P.chrome, [[-.58, -.1, 0], [-.43, 0, 0, .08], [-.1, 0, 0], [0, .025, 0, .05], [.1, 0, 0], [.43, 0, 0, .08], [.58, -.1, 0]], .032, {});
    for (const s of pair) { grip(k, P, [s * .455, -.017, 0], [s * .585, -.104, 0], .042); k.tube(P.knurl, [[s * .15, .0002, 0], [s * .29, .0002, 0]], .037, { ends: false }); }
  });
  // the seat, its post; the rollers that hold the knees down; the plate for the feet
  tube(k, P.frame, [[0, .06, .2], [0, .43, .2]], .07, .07); gusset(k, P, [0, .075, .165], [PI / 2, 0, 0], .1, .1);
  k.box(P.frame, [0, .436, .2], [.18, .012, .2], { r: .003 });
  pad(k, P, [0, .482, .21], [.34, .072, .34], [0], { corner: .08, dent: [[0, 0, .14, .01]] });
  tube(k, P.frame, [[0, .06, -.07], [0, .68, -.07]], .06, .06); gusset(k, P, [0, .075, -.04], [-PI / 2, 0, 0], .11, .11);
  k.near(1, () => { k.lathe(P.black, [[0, 0], [.012, 0, .003], [.026, .008, .004], [.024, .03, .004], [.012, .036]], { at: [.03, .42, -.07], turn: [0, 0, -PI / 2] }); });
  k.tube(P.chrome, [[-.33, .66, -.07], [.33, .66, -.07]], .032, {});
  for (const s of pair) roller(k, P, [s * .2, .66, -.07], .18, .125);
  k.at([0, .13, -.24], [0, .34], () => { k.box(P.steel, [0, 0, 0], [.44, .012, .24], { r: .004, corner: .02 }); k.near(1, () => { for (let i = 0; i < 4; i++) k.box(P.black, [0, .009, -.08 + i * .052], [.38, .007, .014], { r: .003 }); }); });
  tube(k, P.frame, [[0, .06, -.24], [0, .115, -.24]], .05, .05);
  k.near(1, () => k.box(P.steel, [0, H - .025, .2416], [.045, .045, .0016], { r: 0 }));
}

// ------------------------------------------------------------------------------------------------ pedalled and never anywhere
// 0: the one with its works in a moulded casing and a console; 1: the old one with a heavy wheel out in the air, a belt round it and a dial
function bike(k, { shape, r }) {
  const P = finishes(k), turn = r.range(-PI, PI), seatpost = r.range(0, .06);
  const shell = k.of('plastic', 0xffffff, { tint: 1, wear: .9, grime: .7 }), paint = P.frame;
  const stabiliser = (z, wheels) => {
    tube(k, paint, [[-.2, .042, z], [.2, .042, z]], .06, .05, { oval: true });
    for (const s of pair) { k.near(1, () => turned(k, P.black, [[0, 0], [.033, 0], [.036, .004], [.036, .034], [.03, .04], [0, .04]], [s * .196, .042, z], [0, 0, -s * PI / 2], [14, 8, 6])); foot(k, P, s * .17, z, .06, .06, 0, .02); if (wheels) k.near(1, () => turned(k, P.rubber, [[.012, -.011], [.03, -.011], [.035, -.005], [.035, .005], [.03, .011], [.012, .011]], [s * .229, .05, z - .034], [0, 0, -PI / 2], [14, 10])); }
  };
  stabiliser(-.38, true); stabiliser(.38, false);
  // cranks and pedals about the axle at (z: az, y: ay)
  const az = shape ? .08 : .02, ay = .29;
  const cranks = () => {
    for (const s of pair) {
      const a = turn + (s > 0 ? 0 : PI), R = .165, pz = az + Math.sin(a) * R, py = ay + Math.cos(a) * R;
      k.near(1, () => turned(k, P.black, [[0, -.015], [.028, -.015], [.033, -.009], [.033, .009], [.028, .015], [0, .015]], [s * .075, ay, az], [0, 0, -s * PI / 2], [14, 8, 6]));
      tube(k, P.chrome, [[s * .09, ay, az], [s * .09, py, pz]], .016, .032, { up: [1, 0, 0], oval: true });
      k.tube(P.chrome, [[s * .085, py, pz], [s * .12, py, pz]], .014, {});
      k.at([s * .162, py, pz], [0, .1 * s], () => {
        for (const d of pair) k.box(P.black, [0, 0, d * .038], [.09, .022, .016], { r: .003 });
        for (const d of pair) k.box(P.black, [d * .037, 0, 0], [.014, .018, .096], { r: .003 });
        k.near(1, () => k.sheet(P.grip, [[-.044, .012], [-.03, .058, .03], [.03, .058, .03], [.044, .012]], .032, .004, { r: .02 }));
      });
    }
  };
  // the saddle: broad behind, narrow to the front, on a post that goes up and down in its sleeve
  const saddle = (z, y) => {
    k.box(P.black, [0, y - .035, z], [.04, .012, .12], { r: .003 });
    k.lying([0, y, z], () => k.extrude(P.hide, poly(k, [[0, .13, .02], [.03, .11, .025], [.04, .02, .05], [.1, -.07, .05], [.095, -.12, .035], [0, -.135, .05], [-.095, -.12, .035], [-.1, -.07, .05], [-.04, .02, .05], [-.03, .11, .025]]), .052, { r: .022 }));
    k.near(1, () => k.tube(P.piping, [[0, y - .006, z - .127], [.036, y - .006, z - .105], [.047, y - .006, z - .02], [.106, y - .006, z + .075], [.09, y - .006, z + .128], [0, y - .006, z + .14], [-.09, y - .006, z + .128], [-.106, y - .006, z + .075], [-.047, y - .006, z - .02], [-.036, y - .006, z - .105]], .005, { closed: true }));
  };
  const bars = (z, y, w) => {
    k.tube(P.chrome, [[-w, y + .1, z - .1], [-w, y, z - .05, .06], [-w * .6, y - .02, z, .05], [w * .6, y - .02, z, .05], [w, y, z - .05, .06], [w, y + .1, z - .1]], .03, {});
    for (const s of pair) grip(k, P, [s * w, y + .006, z - .053], [s * w, y + .105, z - .102], .044);
    k.box(P.black, [0, y - .02, z], [.075, .055, .055], { r: .012 });
  };
  if (!shape) {
    // the casing: one moulding each side over the wheel and the chain wheel, a seam between them
    const side = [[-.37, .12, .05], [-.34, .36, .1], [-.24, .53, .09], [-.09, .54, .07], [.04, .41, .07], [.19, .43, .06], [.245, .33, .05], [.22, .14, .05], [.13, .09, .03], [-.29, .08, .03]];
    k.side([0, 0, 0], () => {
      for (const s of pair) k.at([0, 0, s * .0345], [0], () => k.extrude(shell, poly(k, side), .067, { r: k.lod ? 0 : .022 }));
      k.box(P.black, [-.06, .28, 0], [.3, .2, .002], { r: 0 });
    });
    for (const s of pair) {
      k.at([s * .069, .32, -.2], [s * PI / 2], () => { turned(k, P.black, [[.1, 0], [.105, .004], [.092, .012], [.03, .014], [0, .014]], [0, 0, 0], [0, PI / 2], [24, 16, 10, 8]); k.near(1, () => turned(k, P.chrome, [[.045, 0], [.04, .004], [0, .005]], [0, 0, .014], [0, PI / 2], [18, 12])); });
      k.near(1, () => turned(k, P.black, [[.062, 0], [.064, .003], [.05, .009], [0, .009]], [s * .069, ay, az], [s * PI / 2, PI / 2], [18, 12, 6]));
      k.near(0, () => { for (const [z, y] of [[-.3, .16], [-.1, .46], [.18, .17], [.16, .37]]) k.box(P.dark, [s * .0691, y, z], [.0012, .012, .012], { r: 0 }); });
      for (const z of [-.29, .2]) tube(k, paint, [[s * .04, .05, z < 0 ? -.38 : .38], [s * .04, .13, z]], .045, .03, { up: [1, 0, 0] });
      k.box(P.dark, [s * .0688, .44, -.19], [.001, .009, .12], { r: 0 });
    }
    cranks();
    // the seat post out of the back of it, its pin, the saddle
    tube(k, shell, [[0, .36, .15], [0, .56, .2]], .075, .07, { up: [1, 0, 0], oval: true });
    k.tube(P.chrome, [[0, .5, .185], [0, .87 + seatpost, .27]], .038, {});
    k.lathe(P.black, [[0, 0], [.01, 0, .003], [.022, .008, .004], [.02, .028, .004], [.01, .034]], { at: [.035, .53, .192], turn: [0, 0, -PI / 2] });
    k.near(1, () => { for (let i = 0; i < 4; i++) k.drum(P.dark, [0, .63 + i * .045, .2115 + i * .0098], .01, .0012, { turn: [0, PI / 2 - .22] }); });
    saddle(.29, .93 + seatpost);
    // the column in front, the bars and the console
    tube(k, shell, [[0, .46, -.23], [0, .74, -.3], [0, .96, -.33]], .085, .065, { up: [1, 0, 0], oval: true, bend: .2 });
    bars(-.3, .96, .2);
    k.at([0, 1.075, -.36], [0, -.55], () => {
      k.loft(shell, [{ y: -.055, w: .16, d: .06, corner: .025, z: -.012 }, { y: -.03, w: .27, d: .085, corner: .03 }, { y: .085, w: .28, d: .085, corner: .03 }, { y: .1, w: .22, d: .055, corner: .025 }], { r: .006 });
      k.box(P.black, [0, .022, .042], [.23, .13, .006], { r: .002, up: 'z', corner: .012 });
      k.box(k.of('dark', 0x2a0d0b), [0, .052, .046], [.17, .046, .002], { r: .0006, up: 'z', corner: .004 });
      k.near(1, () => { for (let i = 0; i < 4; i++) k.box(k.of('vinyl', [0x8d9190, 0x8d9190, 0x8d9190, 0x9c3a2c][i]), [-.066 + i * .044, -.012, .047], [.034, .022, .004], { r: .0015, up: 'z', corner: .005 }); k.print([0, -.042, .0455], [.14, .014], 8, { paper: 0x8a8c88 }); });
      k.near(0, () => { for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) k.box(k.of('dark', 0x55140e, { grime: 0 }), [-.068 + i * .017, .042 + j * .01, .0474], [.006, .005, .0006], { r: 0 }); });
    });
    k.cable(P.cable, [[0, .99, -.36], [.03, .8, -.37], [.02, .55, -.34], [.015, .45, -.29]], .006);
  } else {
    // a heavy wheel: a rim of chromed iron, a painted web, a belt round its top
    const wz = -.19, wy = .32, R = .235;
    turned(k, k.of('chrome', 0xa9abaa, { grime: .8, wear: 1.5 }), [[R - .05, -.022], [R - .008, -.026], [R, -.012], [R, .012], [R - .008, .026], [R - .05, .022], [R - .05, -.022]], [0, wy, wz], [0, 0, PI / 2], [32, 18, 12, 8]);
    turned(k, paint, [[.03, -.01], [R - .046, -.008], [R - .046, .008], [.03, .01]], [0, wy, wz], [0, 0, PI / 2], [32, 18, 12, 8]);
    for (const s of pair) { k.near(1, () => turned(k, P.chrome, [[.012, 0], [.036, 0], [.03, .018], [.012, .02]], [s * .012, wy, wz], [0, 0, -s * PI / 2], [14, 8])); tube(k, paint, [[s * .056, wy, wz], [s * .056, .06, wz - .19]], .022, .036, { up: [1, 0, 0], oval: true }); tube(k, paint, [[s * .056, wy, wz], [s * .056, .66, wz - .02]], .022, .036, { up: [1, 0, 0], oval: true }); k.near(0, () => k.drum(P.bolt, [s * .062, wy, wz], .03, .012, { turn: [0, 0, -s * PI / 2] })); }
    const belt = P.rubber, line = [];
    for (let i = 0; i <= 10; i++) { const a = -1.25 + 2.3 * i / 10; line.push([0, wy + Math.cos(a) * (R + .006), wz + Math.sin(a) * (R + .006)]); }
    k.near(2, () => k.tube(belt, [...line, [0, .16, wz + .24]], .04, { section: [.04, .006, .002], up: [1, 0, 0] }));
    // the frame: down tube, seat tube, the rail at the bottom
    tube(k, paint, [[0, .66, wz - .02], [0, .72, wz + .02, .04], [0, ay, az]], .05, .05, { up: [1, 0, 0], oval: true });
    tube(k, paint, [[0, ay - .02, az - .01], [0, .74, az + .13]], .05, .05, { up: [1, 0, 0], oval: true });
    tube(k, paint, [[0, .06, -.38], [0, .08, -.2], [0, .1, .26, .1], [0, .06, .38]], .045, .045, { up: [1, 0, 0], oval: true });
    tube(k, paint, [[0, ay, az], [0, .1, az + .01]], .05, .05, { up: [1, 0, 0] });
    tube(k, paint, [[0, .62, az + .095], [0, .12, .3]], .034, .034, { up: [1, 0, 0], oval: true });
    // the chain guard
    k.side([.062, 0, 0], () => k.extrude(paint, poly(k, [[az + .11, ay, .1], [az + .05, ay + .11, .08], [az - .05, ay + .11, .08], [wz - .06, wy + .07, .06], [wz - .06, wy - .07, .06], [az - .05, ay - .11, .08], [az + .06, ay - .1, .08]]), .016, { r: .007 }));
    cranks();
    k.tube(P.chrome, [[0, .68, az + .11], [0, .86 + seatpost, az + .165]], .032, {});
    k.lathe(P.black, [[0, 0], [.012, 0, .003], [.026, .008, .004], [.012, .036]], { at: [.028, .72, az + .125], turn: [0, 0, -PI / 2] });
    saddle(az + .2, .92 + seatpost);
    k.tube(P.chrome, [[0, .64, wz - .025], [0, .98, wz - .1]], .034, {});
    bars(wz - .09, .99, .2);
    // the dial that says how far, and the knob that says how hard
    k.at([0, 1.05, wz - .11], [0, -.6], () => { k.lathe(paint, [[0, 0], [.062, 0, .01], [.068, .03, .008], [.06, .038], [0, .038]]); k.lathe(P.chrome, [[.056, .037], [.062, .043, .003], [.052, .046], [.05, .04]]); k.at([0, .0402, 0], [0, -PI / 2], () => k.print([0, 0, 0], [.085, .085], 6, { paper: 0xd8d4c4 })); k.near(1, () => k.box(P.dark, [.012, .0414, -.008], [.04, .0012, .004], { r: 0, turn: [.6] })); });
    tube(k, P.chrome, [[0, .8, wz - .05], [0, .9, wz + .06]], .012, .012, { up: [1, 0, 0], oval: true });
    k.lathe(P.black, [[0, 0], [.028, 0, .006], [.03, .024, .008], [0, .03]], { at: [0, .9, wz + .06], turn: [0, .8] });
  }
}

// ------------------------------------------------------------------------------------------------ what is picked up
// Cast iron, six flats to a head, on a knurled handle. 0: 5 kg, 1: 12.5 kg, 2: 22.5 kg; it lies along z on one of its flats
const BELLS = [[.047, .05, .013], [.06, .072, .015], [.074, .094, .017]];   // [half across the corners, how long a head is, the handle's radius]
const HANDLE = .066;   // half of what is between the heads
function dumbbell(k, { shape }) {
  const P = finishes(k), [R, L, q] = BELLS[shape], y = R * .866;
  for (const s of pair) {
    const z = s * (HANDLE + L / 2);
    k.at([0, 0, z], () => k.extrude(P.iron, poly(k, Array.from({ length: 6 }, (_, i) => [R * Math.cos(i * PI / 3), y + R * Math.sin(i * PI / 3), .012])), L, { r: k.lod ? 0 : .006 }));
    // (the collar it is shrunk on to, and a ring cast on the outer face)
    k.near(1, () => turned(k, P.steel, [[q + .011, 0], [q + .009, .008], [q, .008]], [0, y, s * HANDLE], [0, -s * PI / 2], [12, 8]));
    k.near(0, () => turned(k, P.iron, [[R * .58, 0], [R * .54, .0035], [R * .44, .0035], [R * .4, 0]], [0, y, s * (HANDLE + L)], [0, s * PI / 2], [14]));
  }
  k.tube(P.chrome, [[0, y, -HANDLE], [0, y, HANDLE]], q * 2, { ends: false });
  k.near(1, () => k.tube(P.knurl, [[0, y, -.046], [0, y, .046]], q * 2 + .0024, { ends: false }));
}

// A disc on its edge, its axis along x. 0: 20 kg, 1: 10 kg, 2: 5 kg
function plate(k, { shape, r }) {
  const P = finishes(k), [D, t, colour] = PLATE[[20, 10, 5][shape]];
  disc(k, P, [0, D / 2, 0], D, t, shape === 0 && r() < .4 ? PLATE[25][2] : colour);
}

// A bar left lying on the floor with its discs on
function lying(k, { shape }) {
  const P = finishes(k), sizes = shape ? [PLATE[20], PLATE[10], PLATE[5]] : [PLATE[20]];
  barbell(k, P, [0, PLATE[20][0] / 2, 0], .66, .29, sizes);
}

// ------------------------------------------------------------------------------------------------ the rack they lie on
// Two welded ends and two shelves of angle iron, each shelf two rails that the heads of a dumbbell sit on
const SHELVES = [.34, .74];
function rackFrame(k, { w, h, d }) {
  const P = finishes(k), X = w / 2 - .05;
  for (const s of pair) {
    const x = s * X;
    for (const t of pair) { tube(k, P.frame, [[x, .03, t * .19], [x, h - .02, t * .11]], .05, .07, { up: [0, 0, 1] }); foot(k, P, x, t * .19, .09, .09, 0, .016); }
    tube(k, P.frame, [[x, .1, -.18], [x, .1, .18]], .045, .045); tube(k, P.frame, [[x, h - .04, -.115], [x, h - .04, .115]], .05, .05); cap(k, P, [x, h - .012, -.11], [.055, .012, .06]); cap(k, P, [x, h - .012, .11], [.055, .012, .06]);
    for (const y of SHELVES) { tube(k, P.frame, [[x, y - .03, -.17], [x, y - .03, .17]], .04, .04); k.near(1, () => { for (const t of pair) bolt(k, P, [x + s * .026, y - .03, t * .12], [s * PI / 2], .017); }); }
  }
  tube(k, P.frame, [[-X, .1, 0], [X, .1, 0]], .05, .05);
  // the rails: a flange for the heads to sit on and a lip behind it that they cannot roll over
  for (const y of SHELVES) for (const t of pair) {
    k.box(P.frame, [0, y - .006, t * .1], [2 * X - .02, .012, .05], { r: .002, corner: 0 });
    k.box(P.frame, [0, y + .006, t * .1 + t * .031], [2 * X - .02, .036, .011], { r: .002, corner: 0 });
    k.near(0, () => k.box(P.black, [0, y + .0004, t * .1], [2 * X - .06, .0012, .034], { r: 0 }));
  }
}
function set(r, { w }) {
  const out = [], X = w / 2 - .09;
  for (const [j, y] of SHELVES.entries()) {
    for (let x = -X, shape = j ? 0 : 2; ;) {
      const S = shape + (r() < .25 ? (j ? 1 : -1) : 0), D = BELLS[S][0] * 2;
      if (x + D > X) break;
      if (r() < .84) out.push(['dumbbell', x + D / 2 + r.range(-.008, .008), y, r.range(-.01, .01), r.range(-.09, .09), S]);
      x += D + .032;
      if (j && x > -X * .1) shape = 1;
    }
  }
  return out;
}

export const WEIGHTS = {
  dumbbell: { size: [.16, .15, .34], shapes: 3, make: dumbbell },
  plate: { size: [.06, .45, .45], shapes: 3, make: plate },
  barbell: { size: [1.9, .452, .452], shapes: 2, make: lying },
  dumbbells: { size: (w, d, h) => [w, h, d], sized: true, dress, make: rackFrame, with: set },
  press: { size: [2.02, 1.4, 1.42], shapes: 2, dress, make: press },
  legpress: { size: [-.76, 0, -.99, .76, 1.42, 1.07], shapes: 2, dress, make: legpress },
  squat: { size: [1.9, 2.29, 1.46], shapes: 2, dress, make: squat },
  cable: { size: [1.5, 2.22, .9], shapes: 2, dress, make: cable },
  pulldown: { size: [1.24, 2.12, 1.28], shapes: 2, dress, make: pulldown },
  bike: { size: [.55, 1.23, .96], shapes: 2, dress: (r, n) => [r.pick(n ? [0xd5d3c9, 0x8c2b24, 0x2c4a70] : [0xc9c5b6, 0x44474c, 0x8a3028, 0x32496a]), r.pick(HIDES)], make: bike },
};
