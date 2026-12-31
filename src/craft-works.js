// Crafted props (docs/models.md): what whoever was working on the building left in it. About 1985 to 1997.
import { PRINTS } from './finishes.js';
import { poly, rect, circle } from './kit.js';

const PI = Math.PI, pair = [-1, 1];
const BLACK = 0x35363a, CHROME = 0xb6b8b9;
const hash = (a, b, s) => { const q = Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453; return q - Math.floor(q); };
const noise = (x, y, s) => { const a = Math.floor(x), b = Math.floor(y); let f = x - a, g = y - b; f *= f * (3 - 2 * f); g *= g * (3 - 2 * g); const p = hash(a, b, s), q = hash(a + 1, b, s), r = hash(a, b + 1, s), t = hash(a + 1, b + 1, s); return p + (q - p) * f + (r - p) * g + (p - q - r + t) * f * g; };

// ------------------------------------------------------------------------------------------------ paint
// A tin of paint, d across and h high: ribbed steel with a paper band, a wire handle on the large ones. Open: the paint in it, what ran down, the lid beside it
function tin(k, { d, h, colour, open, bail, turn, runs, seed }) {
  const steel = k.of('zinc', 0x9c9d98, { wear: 1.4, grime: .6 }), paint = k.of('gloss', colour, { grime: .3, wear: .2 }), R = d / 2;
  // the bead at its foot, the body, the rim the lid is driven into
  k.lathe(steel, [[0, .004], [R - .007, .004], [R - .004, 0, .001], [R + .0022, .001, .0014], [R + .0022, .007, .0015], [R, .01], [R, h - .012], [R + .0025, h - .008, .0016], [R + .0025, h - .001, .0016], [R - .002, h + .001, .001], [R - .0045, h - .003], [R - .006, h - .004]]);
  if (!open) k.lathe(steel, [[R - .006, h - .004], [R - .012, h - .0015, .0015], [R - .018, h - .006, .0015], [R - .022, h - .0045], [0, h - .0045]]);
  else {
    k.lathe(steel, [[R - .006, h - .004], [R - .007, h * .55], [0, h * .55]]);
    k.lathe(paint, [[R - .0074, h - .045], [R * .5, h - .043], [0, h - .044]]);
  }
  // the band round it, what was printed on it, and a run or two of what was inside
  const band = k.of('paper', 0xcfc8b4, { grime: .7 });
  k.lathe(band, [[R + .0017, h * .313], [R + .0017, h * .82]]);
  k.near(2, () => { const n = [24, 12, 6][k.lod] ?? 6; k.page(k.of('print', 0xcfc8b4, { grime: .8 }), n, 1, (u, v) => { const a = -1.3 + 2.6 * u + turn, q = R + .0034; return [Math.sin(a) * q, h * (.34 + .42 * v), Math.cos(a) * q]; }, PRINTS.notice); });
  k.lathe(k.of('powder', colour, { grime: .6 }), [[R + .003, h * .15], [R + .003, h * .31]]);
  k.near(1, () => {
    for (const [a, len, w] of runs) {
      const n = [6, 3][k.lod];
      k.grid(paint, 2, n, (i, j) => { const t = 1 - j / n, y = h - t * len * h + .0014 * (1 - t), wide = w * (1 - .45 * t) + (t > .86 ? w * .5 : 0) * Math.sin(PI * (t - .86) / .14), q = R + .0046 + .0006 * Math.sin(t * 7) * w / .01, b = a + (i - 1) * wide / R; return [Math.sin(b) * q, y, Math.cos(b) * q]; });
    }
  });
  if (bail) {
    const wire = k.of('zinc', 0x8a8b86, { wear: 1.2 });
    for (const s of pair) k.drum(steel, [s * (R - .0005), h - .035, 0], .018, .008, { turn: [0, 0, -s * PI / 2], r: .002 });
    // fallen over to one side, lying against the tin
    const n = [14, 8, 5, 4][k.lod];
    k.tube(wire, Array.from({ length: n + 1 }, (_, i) => { const t = i / n * PI; return [-(R + .0075) * Math.cos(t), h - .035 - Math.sin(t) * h * .5, Math.sin(t) * (R + .008)]; }), .0032);
    k.near(1, () => k.tube(k.of('plastic', 0x8a6a4a), [[-.035, h - .035 - h * .495, R + .0073], [.035, h - .035 - h * .495, R + .0073]], .014, { round: true }));
  }
}

function paintpots(k, r, shape) {
  const colours = [0xc9c2a4, 0xa8b8a4, 0xb9a48c, 0x98a8b8], c = colours[r.int(0, 3)], c2 = colours[r.int(0, 3)];
  // the dust sheet: thrown down, not spread
  k.cloth(k.of('canvas', 0xb0a892, { grime: .9, wear: .4 }), [-.02, .09, .0], [.82, .74], { crumpled: .34, turn: r.range(-.3, .3), thick: .004, stiff: .35, solids: [{ rod: [.02, .004, .3, .4, .006, .23, .03] }, { rod: [-.36, .002, -.33, -.2, .004, -.36, .03] }, { rod: [-.14, .002, .06, -.02, .004, .02, .02] }] });
  const tins = [
    { x: -.2 + r.range(-.03, .03), z: -.12, d: .19, h: .2, colour: c, open: false, bail: true },
    { x: .005 + r.range(-.01, .03), z: -.2 + r.range(-.02, .02), d: .155, h: .17, colour: c, open: true, bail: true },
    { x: -.26, z: .12 + r.range(-.03, .03), d: .11, h: .13, colour: c2, open: false, bail: false },
  ];
  for (const [i, t] of tins.entries()) {
    const turn = r.range(-1.4, 1.4), runs = [[r.range(-1, 1), r.range(.3, .75), r.range(.006, .012)], [r.range(1, 3), r.range(.15, .4), r.range(.004, .008)]];
    if (shape === 1 && i === 2) continue;
    k.at([t.x, .0035, t.z], [r.range(-PI, PI)], () => tin(k, { ...t, turn, runs: t.open ? runs : [runs[1]], seed: i }));
    if (t.open) {   // its lid, upside down, what was on it still wet
      k.at([t.x + .15, .003, t.z - .03], [r.range(-1, 1), r.range(-.03, .03)], () => {
        const R = t.d / 2 - .006;
        k.lathe(k.of('zinc', 0x9c9d98, { wear: 1.4 }), [[0, .0035], [R - .016, .0035], [R - .012, .0006, .001], [R - .004, .0012, .0015], [R, .009, .0015], [R - .003, .011], [R - .006, .005, .001], [0, .0048]]);
        k.lathe(k.of('gloss', t.colour, { wear: .2 }), [[R - .011, .0056], [R * .4, .0068], [0, .0062]]);
      });
    }
  }
  // the tray, pressed steel, the roller in it with its handle out over the edge, a brush across the corner
  const steel = k.of('powder', 0x45474a, { wear: 1.6, grime: .6 }), wet = k.of('gloss', c, { wear: .2, grime: .3 }), chrome = k.of('brushed', CHROME, { grime: .5 });
  k.at([.2, .0035, .07], [r.range(-.3, .3)], () => {
    k.sheet(steel, [[-.165, .05, .004], [-.148, .004, .008], [.03, .004, .006], [.165, .042, .004]], .262, .0022, { r: .006 });
    for (const s of pair) k.at([0, 0, s * .131], [0], () => k.extrude(steel, poly(k, [[-.163, .048, 0], [-.147, .005, 0], [.03, .005, 0], [.163, .041, 0]]), .0026, { r: 0 }));
    k.box(wet, [-.062, .0128, 0], [.156, .0024, .255], { r: 0 });
    // the roller: a sleeve gone stiff with paint, its end caps, the wire and the grip
    const x = .045, y = .044;
    k.tube(k.of('felt', c, { grime: .5 }), [[x, y, -.092], [x, y, .092]], .046, { up: [0, 1, 0] });
    for (const s of pair) k.tube(k.of('plastic', BLACK), [[x, y, s * .092], [x, y, s * .1]], .032);
    k.tube(chrome, [[x, y, -.1], [x, y, -.112, .006], [x + .08, y + .022, -.112, .02], [x + .1, y + .028, 0, .02], [x + .185, y + .024, 0]], .006);
    k.tube(k.of('plastic', 0x2f3440), [[x + .175, y + .0245, 0], [x + .285, y + .022, 0]], .03, { round: true, size: (t) => 1 - .15 * Math.sin(PI * t) });
  });
  k.at([-.04, .04, .24], [r.range(-.6, .6)], () => {
    const wood = k.of('wood', 0x9c7a50, { wear: 1.5 });
    k.tube(wood, [[-.16, 0, 0], [-.045, 0, 0]], .02, { section: [.012, .022, .005], up: [0, 0, 1], size: (t) => [1, .7 + .6 * t] });
    k.box(k.of('brushed', CHROME, { grime: .8 }), [-.022, 0, 0], [.05, .016, .06], { r: .002 });
    k.box(k.of('weave', 0x3a2c1c, { grime: .7 }), [.028, 0, 0], [.05, .013, .057], { r: .004 });
    k.box(wet, [.064, -.001, 0], [.024, .009, .054], { r: .0035 });
  });
  // drips on the carpet, round about
  const drips = Array.from({ length: 9 }, () => [r.range(-.46, .46), r.range(-.42, .42), r.range(.006, .022)]);
  k.near(1, () => { for (const [x, z, s] of drips) if (Math.abs(x) > .43 || Math.abs(z) > .39) k.drum(wet, [x, .0002, z], s, .0011, { r: 0 }); });
}

// ------------------------------------------------------------------------------------------------ ceiling tiles
// One tile of pressed mineral fibre, two feet square: its painted face fissured, a corner or two broken off. chips: how much is off each corner (m)
function tile(k, { chips, seed, face, old }) {
  const S = .298, board = k.of('board', old ? 0xb4ac96 : 0xc6c0ae, { grime: old ? .8 : .4, wear: 1.4 });
  const corners = [[S, S], [-S, S], [-S, -S], [S, -S]], pts = [];
  for (let i = 0; i < 4; i++) {
    const [x, z] = corners[i], c = chips[i], [px, pz] = corners[(i + 3) % 4], [nx, nz] = corners[(i + 1) % 4];
    const to = (a, b, q) => [x + Math.sign(a - x) * q, z + Math.sign(b - z) * q, 0];
    if (c > .004) pts.push(to(px, pz, c), [x + (Math.sign(px - x) + Math.sign(nx - x)) * c * .34, z + (Math.sign(pz - z) + Math.sign(nz - z)) * c * .3, 0], to(nx, nz, c * .8));
    else pts.push([x, z, .002]);
  }
  k.lying([0, 0, 0], () => k.extrude(board, poly(k, pts.map(([x, z, q]) => [x, -z, q])), .0158, { r: .0018 }));
  if (face) k.near(1, () => {
    // the painted face: a fine grain, a water stain that has dried in from one corner, and the short worms of its fissures
    const n = [14, 6][k.lod], W = 2 * S - .075, paint = k.of('board', old ? 0xbdb7a5 : 0xd2cdbd, { grime: .4, wear: 0 });
    const sx = hash(seed, 1, 2) - .5, sz = hash(seed, 3, 4) < .5 ? -.5 : .5;
    k.grid(paint, n, n, (i, j) => [(i / n - .5) * W, .0086, (.5 - j / n) * W], { tint: (i, j) => { const d = Math.hypot(i / n - .5 - sx, .5 - j / n - sz) + .22 * noise(i * .6, j * .6, seed), wet = old ? Math.max(0, Math.min(1, (.55 - d) * 5)) : 0, g = .97 + .06 * noise(i * 2.7, j * 2.3, seed + 3); return [g * (1 - .05 * wet), g * (1 - .12 * wet), g * (1 - .27 * wet)]; } });
    const dark = k.of('dark', 0x55503f);
    if (!k.lod) for (let i = 0; i < 90; i++) { const x = (hash(seed, i, 7) - .5) * (W - .02), z = (hash(seed, i, 8) - .5) * (W - .02); k.box(dark, [x, .0089, z], [.004 + .014 * hash(seed, i, 9), .0004, .0022], { r: 0, turn: [hash(seed, i, 10) * PI] }); }
  });
}
function tilestack(k, r) {
  const card = k.of('card', 0xa48a62, { wear: 1.5, grime: .7 }), tape = k.of('gloss', 0x87683f, { wear: .7 }), white = k.of('enamel', 0xcfccbc, { grime: .6, wear: 1.5 });
  // a carton of new ones, never opened
  const bx = -.1, bz = -.02, by = .19;
  k.at([bx, 0, bz], [r.range(-.06, .06)], () => {
    k.box(card, [0, by / 2 + .001, 0], [.63, by, .63], { r: .006 });
    k.box(tape, [0, by + .0016, 0], [.634, .001, .05], { r: 0 });
    for (const s of pair) k.box(tape, [s * .3158, by - .04, 0], [.001, .08, .05], { r: 0 });
    k.near(2, () => { k.box(k.of('paper', 0xd2ccb8, { wear: 0 }), [-.12, .09, .3158], [.17, .09, .001], { r: 0 }); k.print([-.12, .09, .3172], [.16, .08], PRINTS.form, { paper: 0xd2ccb8 }); k.print([.16, .08, .3163], [.1, .07], PRINTS.warning, { paper: 0xa48a62 }); });
  });
  // the old ones on top of it, taken down one after another
  const n = r.int(8, 10);
  let y = by + .0105;
  for (let i = 0; i < n; i++) {
    const chips = [0, 1, 2, 3].map(() => (r() < .2 ? r.range(.02, .06) : 0)), x = bx + r.range(-.025, .025), z = bz + r.range(-.025, .025), a = r.range(-.08, .08), seed = r.range(0, 99);
    k.at([x, y, z], [a], () => tile(k, { chips, seed, face: i === n - 1, old: true }));
    y += .0164;
  }
  // one stood against the side, its face out
  const lean = r.range(.2, .3), seed = r.range(0, 99);
  k.at([bx + .318 + .298 * Math.sin(lean) + .026, .298 * Math.cos(lean) + .008 * Math.sin(lean), bz + .02], [0, 0, lean], () => k.at([0, 0, 0], [0, 0, -PI / 2], () => tile(k, { chips: [0, .05, 0, 0], seed, face: true, old: true })));
  // lengths of the grid they sat in, and crumbs of a broken one
  for (let i = 0; i < 3; i++) {
    const x = r.range(-.02, .02), a = r.range(-.05, .05);
    k.at([x, .0028 + i * .0034, .37 + i * .03], [a * .6], () => { k.box(white, [0, 0, 0], [.9, .0016, .024], { r: .0004 }); k.box(white, [0, .0135, 0], [.9, .026, .0016], { r: .0004 }); k.box(white, [0, .028, 0], [.9, .006, .006], { r: .002 }); });
  }
  const board = k.of('board', 0xbab29c, { grime: .7 });
  for (let i = 0; i < 9; i++) {
    const x = r.range(.29, .45), z = r.range(-.42, .28), s = r.range(.015, .07), a = r.range(-PI, PI), q = [r(), r(), r(), r(), r()];
    k.at([x, .0082 + i * .0005, z], [a], () => k.lying([0, 0, 0], () => k.extrude(board, poly(k, q.map((v, j) => { const t = j / 5 * 2 * PI; return [Math.cos(t) * s * (.45 + .7 * v), Math.sin(t) * s * (.45 + .7 * q[(j + 2) % 5]), 0]; })), .015, { r: .0012 })));
  }
}

// ------------------------------------------------------------------------------------------------ the pail
// 0: galvanised steel with ribs, a rolled rim and a wire handle with a wooden grip; 1: a plastic one with a lip to pour from. There is water in it still
function bucket(k, r, shape) {
  const steel = shape === 0, body = steel ? k.of('zinc', 0xa4a6a2, { wear: 1.5, grime: .8 }) : k.of('plastic', 0xffffff, { tint: 1, wear: 1.2, grime: .8 }), H = .262, R = .138, base = .102;
  const wall = (y) => base + (R - base) * (y - .012) / (H - .012);
  const rib = (y) => [[wall(y - .009), y - .009], [wall(y) + .0036, y, .006], [wall(y + .009), y + .009]];
  k.lathe(body, [[0, .014], [base - .012, .014], [base - .006, 0, .002], [base + .004, .001, .002], [base, .014, .002], ...(steel ? [...rib(.066), ...rib(.2)] : []), [wall(H - .014), H - .014], [R + .008, H - .006, .004], [R + .0085, H + .003, .0042], [R + .001, H + .006, .003], [R - .0035, H, .002], [wall(.028) - .0028, .022, .004], [0, .022]]);
  // the water, what it left above itself, the drips
  const y = r.range(.09, .14), q = wall(y) - .0032;
  k.lathe(k.of('mirrorglass', steel ? 0x2c2a22 : 0x26302e, { grime: .5 }), [[q, y], [q * .55, y + .0003], [0, y + .0003]]);
  k.near(1, () => k.lathe(k.of('powder', 0x6a5f48, { grime: .9 }), [[wall(y + .024) - .0036, y + .024], [wall(y + .012) - .0036, y + .012]]));
  const rust = Array.from({ length: 5 }, () => r.range(-PI, PI));
  if (steel) k.near(1, () => { for (let i = 0; i < 5; i++) { const a = rust[i], w = .012; k.grid(k.of('powder', 0x74553a, { grime: .9 }), 1, 3, (u, v) => { const t = v / 3, yy = .016 + t * (.02 + .02 * hash(i, 1, 2)), b = a + (u - .5) * w / wall(yy) * (1 - .8 * t), s = wall(yy) + .0009; return [Math.sin(b) * s, yy, Math.cos(b) * s]; }); } });
  if (!steel) k.near(2, () => { const n = [8, 4, 2][k.lod]; k.page(k.of('print', 0xffffff, { tint: 1 }), n, 1, (u, v) => { const a = -.55 + 1.1 * u, yy = .1 + v * .07, s = wall(yy) + .001; return [Math.sin(a) * s, yy, Math.cos(a) * s]; }, PRINTS.stamp); });
  // the ears the handle turns in, and the handle: up and over to one side
  const wire = k.of('zinc', 0x86877f, { wear: 1.4 });
  for (const s of pair) {
    if (steel) k.box(body, [s * (R + .003), H - .028, 0], [.008, .045, .032], { r: .002, corner: .012, up: 'x' });
    else k.drum(body, [s * (R - .002), H - .022, 0], .026, .014, { turn: [0, 0, -s * PI / 2], r: .003 });
    k.near(1, () => k.drum(wire, [s * (R + .006), H - .022, 0], .011, .005, { turn: [0, 0, -s * PI / 2] }));
  }
  const n = [16, 9, 5, 4][k.lod], tip = r.range(.35, .75) * (r() < .5 ? -1 : 1);
  const at = (t) => { const x = -(R + .008) * Math.cos(t), up = (R + .004) * Math.sin(t); return [x, H - .022 + up * Math.cos(tip), up * Math.sin(tip)]; };
  k.tube(wire, Array.from({ length: n + 1 }, (_, i) => at(i / n * PI)), .005);
  k.tube(steel ? k.of('wood', 0x8a6a44, { wear: 1.6 }) : k.of('plastic', 0xd2cec0), [at(PI * .4), at(PI * .5), at(PI * .6)], .018, { round: true });
}

// ------------------------------------------------------------------------------------------------ the stepladder
// An aluminium pair of steps, 1.5 m: two stiles of U section with ribbed treads riveted between, two legs behind on a hinge under a moulded tray,
// the stays that hold them apart, rubber feet
function ladder(k, r) {
  const alu = k.of('brushed', 0xb0b2b0, { wear: 1.4, grime: .5 }), dark = k.of('plastic', 0x3b3c3f, { wear: 1.2, grime: .7 }), rubber = k.of('rubber', 0x2c2d30), steel = k.of('zinc', 0x8c8e88), H = 1.42;
  const front = (t, s) => [s * (.222 - .05 * t), t * H, .2 - .18 * t], back = (t, s) => [s * (.2 - .048 * t), t * H * .985, -.215 + .19 * t];
  for (const s of pair) {
    k.tube(alu, [front(.012, s), front(1, s)], .045, { section: [.022, .052, .003], up: [0, 0, 1] });
    k.tube(alu, [back(.012, s), back(1, s)], .038, { section: [.02, .038, .003], up: [0, 0, 1] });
    for (const p of [front(.012, s), back(.012, s)]) { k.box(rubber, [p[0], .018, p[2]], [.036, .034, .064], { r: .007 }); }
    // the grooves down the stile, and the stay that stops them spreading, folding in the middle
    k.near(1, () => k.tube(k.of('dark', 0x55564f), [[front(.04, s)[0] + s * .0116, front(.04, s)[1], front(.04, s)[2]], [front(.96, s)[0] + s * .0116, front(.96, s)[1], front(.96, s)[2]]], .004, { section: [.0012, .012, .0004], up: [0, 0, 1], ends: false }));
    const a = front(.46, s), b = back(.47, s), mid = [(a[0] + b[0]) / 2 - s * .004, a[1] - .03, (a[2] + b[2]) / 2];
    k.tube(steel, [[a[0] - s * .014, a[1], a[2]], [mid[0] - s * .014, mid[1], mid[2]], [b[0] - s * .013, b[1], b[2]]], .016, { section: [.004, .018, .0012], up: [0, 1, 0] });
    k.near(1, () => { for (const p of [a, b, mid]) k.drum(steel, [p[0] - s * .016, p[1], p[2]], .014, .008, { turn: [0, 0, s * PI / 2], r: .002 }); });
  }
  // five treads, each a channel with its ridges, and the rivets that hold it
  for (let i = 0; i < 5; i++) {
    const t = .17 + i * .168, p = front(t, 1), w = 2 * p[0] + .006;
    k.box(alu, [0, p[1], p[2] + .004], [w, .022, .086], { r: .003 });
    k.near(1, () => { for (let j = 0; j < 4; j++) k.box(alu, [0, p[1] + .0125, p[2] - .026 + j * .02], [w - .03, .004, .008], { r: .001 }); });
    k.near(1, () => { for (const s of pair) for (const z of [-.02, .022]) k.drum(steel, [s * (p[0] + .011), p[1], p[2] + z], .009, .004, { turn: [0, 0, -s * PI / 2], r: .001 }); });
  }
  // the braces across the legs behind
  for (const t of [.22, .7]) { const p = back(t, 1); k.box(alu, [0, p[1], p[2]], [2 * p[0], .032, .012], { r: .002 }); }
  // the tray on top: moulded, with hollows for what one has in one's hand
  const top = H + .012;
  k.box(dark, [0, top, -.004], [.39, .03, .14], { r: .009, corner: .03 });
  k.box(dark, [0, top + .025, -.063], [.36, .024, .016], { r: .006 });
  for (const s of pair) k.box(dark, [s * .182, top + .022, -.002], [.018, .018, .11], { r: .005 });
  k.near(1, () => { for (const [x, w] of [[-.1, .1], [.02, .09], [.12, .06]]) k.box(k.of('dark', 0x0e0e10), [x, top + .0158, .004], [w, .0016, .09], { r: 0, corner: .02 }); for (const s of pair) k.drum(steel, [s * .192, top - .002, -.008], .014, .006, { turn: [0, 0, -s * PI / 2], r: .001 }); });
  // a label gone yellow, a splash of paint, a rag over a tread
  k.near(2, () => { const p = front(.55, -1); k.at([p[0] - .0125, p[1], p[2]], [-PI / 2], () => k.print([0, 0, 0], [.034, .14], PRINTS.warning, { paper: 0xc4ae60 })); });
  const paint = k.of('gloss', 0xc9c2a4, { wear: .2 }), drops = Array.from({ length: 8 }, () => [r.range(-.12, .12), r.int(1, 4), r.range(.006, .02), r.range(-.02, .02)]);
  k.near(1, () => { for (const [x, i, s, z] of drops) { const p = front(.17 + i * .168, 1); k.drum(paint, [x, p[1] + .0143, p[2] + z + .004], s, .0009, { r: 0 }); } });
}

export const WORKS = {
  // A dust sheet, the tins of the second coat, a tray with its roller, a brush
  paintpots: { size: [1.1, .34, .98], shapes: 2, make(k, { shape, r }) { paintpots(k, r, shape); } },
  // Ceiling tiles taken down to get at something, and left, on a carton of new ones
  tilestack: { size: [-.47, 0, -.48, .54, .63, .48], make(k, { r }) { tilestack(k, r); } },
  bucket: { size: [.33, .42, .34], shapes: 2, dress: (r) => [r.pick([0x35607c, 0x8f3d30, 0x5a5d58, 0x3f6a52])], make(k, { shape, r }) { bucket(k, r, shape); } },
  ladder: { size: [.5, 1.5, .52], make(k, { r }) { ladder(k, r); } },
};
