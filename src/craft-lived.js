// Crafted props (docs/models.md): what the offices have been left with, being moved out of, painted, damp or never finished. About 1985 to 1997.
import { PRINTS } from './finishes.js';
import { poly, rect, circle } from './kit.js';

const PI = Math.PI, pair = [-1, 1];
const BLACK = 0x35363a, PAPER = 0xe9e5d8, CHROME = 0xb6b8b9;

// ------------------------------------------------------------------------------------------------ boxes of corrugated board
// The four walls of one, [w, h, d], a little full in the belly and crushed at one corner (dent: m, at corner 0..3: front right, back right, back left, front left)
function walls(k, f, w, h, d, { full = .004, dent = 0, corner = 0, inward = false, from = 0, to = h, inset = 0 }) {
  const q = [8, 5, 3, 2][k.lod], rows = [6, 4, 2, 1][k.lod], R = .008, out = [], W = w / 2 - inset, D = d / 2 - inset;
  const C = [[W, D], [W, -D], [-W, -D], [-W, D]];
  // round it, from the front left corner to the right: [x, z, how far out it bulges there (0 at a corner), how near the crushed corner]
  const corners = [[-W, D], [W, D], [W, -D], [-W, -D]], nrm = [[0, 1], [1, 0], [0, -1], [-1, 0]];
  for (let s = 0; s < 4; s++) {
    const a = corners[s], b = corners[(s + 1) % 4], n = nrm[s], len = Math.hypot(b[0] - a[0], b[1] - a[1]), t0 = R / len;
    for (let i = 0; i <= q; i++) {
      const t = t0 + (1 - 2 * t0) * i / q, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      out.push([x, z, Math.sin(PI * t), n[0], n[1]]);
    }
    // the fold of the corner
    const c = corners[(s + 1) % 4], m = nrm[(s + 1) % 4];
    if (!k.lod) out.push([c[0] - Math.sign(c[0]) * R * .29, c[1] - Math.sign(c[1]) * R * .29, 0, (n[0] + m[0]) * .7, (n[1] + m[1]) * .7]);
  }
  const N = out.length, at = (i, v) => {
    const p = out[((i % N) + N) % N], y = from + (to - from) * v, near = Math.max(0, 1 - Math.hypot(p[0] - C[corner][0], p[1] - C[corner][1]) / .14), deep = dent * near * near * Math.sin(PI * Math.max(0, Math.min(1, (v - .3) / .7)));
    const bulge = full * p[2] * Math.sin(PI * v);
    return [p[0] + p[3] * bulge - Math.sign(C[corner][0]) * deep, y - deep * .7, p[1] + p[4] * bulge - Math.sign(C[corner][1]) * deep];
  };
  k.grid(f, N, rows, (i, j) => at(inward ? N - i : i, j / rows), { wrap: true, edge: (i, j) => (out[((i % N) + N) % N][2] === 0 ? .7 : j === 0 || j === rows ? .5 : 0) });
}
// A strip laid on the front (side 0), right (1), back (2) or left (3) of such a box: u0..u1 across it, y0..y1 up it, standing off by `off`
function onSide(k, side, w, d, h, full, f, u0, u1, y0, y1, off) {
  const n = [6, 4, 2, 1][k.lod], m = [6, 4, 2, 1][k.lod], W = side % 2 ? d : w, D = side % 2 ? w : d;
  k.at([0, 0, 0], [side * PI / 2], () => k.grid(f, n, m, (i, j) => {
    const x = u0 + (u1 - u0) * i / n, y = y0 + (y1 - y0) * j / m, t = x / W + .5;
    return [x, y, D / 2 + full * Math.sin(PI * Math.max(0, Math.min(1, t))) * Math.sin(PI * Math.min(1, y / h)) + off];
  }));
}

// A carton, W x H x D (a removal carton is 450 x 415 x 440), shut and taped or open with what was thrown into it. The one carton there is: the mall's
// racking is stacked with it too (craft-shelves.js). Shut, it asks `r` for nothing
export function carton(k, r, { W, H, D, open, card, dent = 0, corner = 0, mark }) {
  const inner = k.of('card', 0x8a6e4a, { grime: .7 }), tape = k.of('gloss', 0x8a6c46, { wear: .7, grime: .5 }), dark = k.of('dark', 0x241a10), t = .0045, full = .0055;
  const tone = k.of('card', 0x86704c, { wear: 1.6, grime: .6 });
  walls(k, card, W, H, D, { full, dent: open ? 0 : dent, corner });
  k.box(card, [0, .0022, 0], [W - .012, .0036, D - .012], { r: 0 });
  if (!open) {
    // two flaps that meet along the middle, and the tape over the seam and down both ends
    k.box(dark, [0, H - .005, 0], [W - .01, .002, D - .01], { r: 0 });
    for (const s of pair) k.box(card, [0, H + .0016, s * (D / 4 + .0008)], [W - .003, .0034, D / 2 - .0022], { r: .0012, corner: .006 });
    k.box(tape, [0, H + .0041, 0], [W + .004, .001, .048], { r: 0 });
    for (const side of [1, 3]) onSide(k, side, W, D, H, full, tape, -.024, .024, H - .075, H + .004, .0028);
  } else {
    walls(k, inner, W, H, D, { full, inward: true, from: .006, inset: t });
    // the edge of the board between the two skins
    k.near(1, () => { for (const s of pair) { k.box(tone, [0, H - .001, s * (D / 2 - t / 2)], [W - .012, .0022, t], { r: 0 }); k.box(tone, [s * (W / 2 - t / 2), H - .001, 0], [t, .0022, D - .012], { r: 0 }); } });
    // the four flaps, each as it was left: two out, one up, one hanging
    const out = [r.range(.5, 1.4), r.range(1.9, 2.6), r.range(.18, .5), r.range(1.3, 2.1)];
    for (let s = 0; s < 4; s++) {
      const long = s % 2 === 0, span = (long ? W : D) - .012, deep = (long ? D : W) / 2 - .014, face = (long ? D : W) / 2 - .002;
      k.at([0, H, 0], [s * PI / 2], () => k.at([0, -.001, face], [0, out[s]], () => { k.box(card, [0, deep / 2, 0], [span - .012, deep, .0036], { r: .0012, up: 'z', corner: .006 }); if (s === 2) k.box(tape, [0, deep - .03, .0026], [.048, .06, .001], { r: 0 }); }));
    }
    // what is in it: folders on their edges, leaning; a lever arch file; a cable
    const buff = k.of('card', 0xc0a064, { grime: .6 }), blue = k.of('vinyl', 0x2f4060, { grime: .7 }), paper = k.of('paper', PAPER, { grime: .35, wear: 0 });
    let x = -W / 2 + .045;
    for (let i = 0; i < 7; i++) {
      const th = r.range(.016, .036), hh = r.range(.26, .33), lean = r.range(.04, .2) * (i > 3 ? 1 : .4), c = r.int(0, 3), tab = r.range(-.1, .1);
      if (x + th > W / 2 - .12) break;
      k.at([x + th / 2 + .008 + hh / 2 * Math.sin(lean), .012 + th / 2 * Math.sin(lean), r.range(-.012, .012)], [0, 0, -lean], () => {
        if (c === 2) { k.box(blue, [0, hh / 2, 0], [th + .012, hh + .03, .3], { r: .002 }); k.near(1, () => k.box(paper, [0, hh * .55, .151], [th * .7, .1, .0016], { r: 0 })); }
        else { k.box(buff, [-th / 2, hh / 2, 0], [.0022, hh, D - .08], { r: .0008 }); k.box(paper, [0, hh * .48, .002], [th - .0036, hh * .93, D - .1], { r: .0008 }); k.box(buff, [th / 2, hh / 2 - .008, -.003], [.0022, hh - .016, D - .08], { r: .0008 }); k.near(1, () => k.box(buff, [-th / 2, hh + .009, tab], [.0022, .02, .06], { r: .0006 })); }
      });
      x += th + hh * Math.sin(lean) * .25 + .012;
    }
    k.box(paper, [W / 2 - .085, .12, -.02], [.12, .22, D - .14], { r: .003, turn: [.05, 0, .03] });
    k.cable(k.of('rubber', BLACK), [[W / 2 - .12, .236, -.14], [W / 2 - .07, .25, -.04], [W / 2 - .11, .24, .05], [W / 2 - .06, .255, .12], [W / 2 + .004, H + .006, .13], [W / 2 + .03, H - .11, .14]], .0065);
  }
  k.near(2, () => {
    // somebody's writing on the front, a label on the side, the slot to carry it by
    k.print([-W * .06, H * .6, D / 2 + full * Math.sin(PI * .6) + .0012], [W * .6, H * .3], PRINTS.handwriting, { paper: mark });
    for (const side of [1, 3]) onSide(k, side, W, D, H, full, k.of('dark', 0x1c140c), -.05, .05, H - .1, H - .078, .0022);
    k.at([0, 0, 0], [PI / 2], () => k.print([D * .18, H * .32, W / 2 + full * Math.sin(PI * .32) * .9 + .0014], [.1, .07], PRINTS.barcode, { paper: 0xd9d4c2 }));
  });
}

const CARDS = [0xb08e62, 0xa5845a, 0xb8976a, 0x96784f];
// A storage box for files, 340 wide, 280 high, 390 deep, with a lid that goes down over it. The lid may lie askew (lid: rad) or beside what is in it
function archiveBox(k, r, card, white, W, H, D, lift, turn) {
  const full = .0025, tone = k.of('card', 0x6e6048, { grime: .7 });
  walls(k, card, W, H - .012, D, { full, corner: 1, dent: 0 });
  k.box(card, [0, .0022, 0], [W - .012, .0036, D - .012], { r: 0 });
  // the lid: its top, and a skirt of 55 mm round it, a finger wider than the box
  k.at([0, H - .012 + lift, 0], [turn, 0, lift * .9], () => {
    const w = W + .016, d = D + .016;
    k.box(card, [0, .0095, 0], [w, .0042, d], { r: .0016, corner: .008 });
    for (const s of pair) { k.box(card, [0, -.019, s * (d / 2 - .0022)], [w - .001, .054, .0032], { r: .001 }); k.box(card, [s * (w / 2 - .0022), -.019, 0], [.0032, .054, d - .0075], { r: .001 }); }
    k.near(1, () => { for (const s of pair) k.box(tone, [0, -.0475, s * (d / 2 - .0022)], [w - .012, .0022, .004], { r: 0 }); });
  });
  k.box(k.of('dark', 0x1c140c), [0, H - .03, 0], [W - .016, .002, D - .016], { r: 0 });
  // the end that faces out: a hole for the fingers, a label in a printed frame, what was written on it
  const label = r() < .5 ? PRINTS.form : PRINTS.handwriting;
  k.near(2, () => {
    k.box(k.of('dark', 0x1c140c), [0, H - .098, D / 2 + full * .7 + .0004], [.082, .026, .0016], { r: .0008, up: 'z', corner: .012 });
    k.box(white, [0, H * .34, D / 2 + full * .9 + .0018], [.168, .094, .0016], { r: 0 });
    k.print([0, H * .34, D / 2 + full * .9 + .0036], [.158, .084], label, { paper: 0xd9d4c2 });
  });
  k.at([0, 0, 0], [PI / 2], () => k.near(1, () => k.print([-.02, H * .5, W / 2 + full + .0016], [.14, .06], PRINTS.handwriting, { paper: 0xb8976a })));
}

// ------------------------------------------------------------------------------------------------ the copier
// A floor copier of about 1990, 930 wide with its trays: on a cabinet of paper drawers on castors, the engine with the glass on top under a
// feeder, the panel along its front edge, paper coming out on the left and going in by hand on the right. open: the feeder up, a drawer left out
function copier(k, r, open) {
  const shell = k.of('melamine', 0xc6c0ae, { wear: 1, grime: .65 }), pale = k.of('melamine', 0xd2cdbd, { grime: .6 }), grey = k.of('plastic', 0x7c7a72, { wear: .9, grime: .6 }), black = k.of('plastic', 0x34353a, { grime: .5 }), dark = k.of('dark', 0x0e0f10), rubber = k.of('rubber', 0x2c2d30), steel = k.of('brushed', CHROME, { grime: .5 }), paper = k.of('paper', PAPER, { grime: .2, wear: 0 });
  // castors, and the cabinet with its two drawers
  for (const sx of pair) for (const sz of pair) k.castor({ tyre: rubber, hub: grey, fork: grey, stem: steel }, [sx * .25, .092, sz * .22 - .04], .062, { twin: false, yaw: r.range(-PI, PI) });
  k.box(grey, [0, .1, -.04], [.63, .032, .57], { r: .006 });
  k.box(shell, [0, .36, -.05], [.62, .49, .55], { r: .01, corner: .024 });
  for (let i = 0; i < 2; i++) {
    const y = .245 + i * .23, out = open && i === 1 ? .2 : 0;
    k.at([0, y, .2275 + out], [0], () => {
      k.box(dark, [0, 0, -.001], [.596, .218, .004], { r: 0 });
      k.box(pale, [0, 0, .0095], [.586, .208, .019], { r: .005, up: 'z', corner: .007 });
      // the grip let into its top edge, the size it takes, a lamp
      k.box(dark, [0, .062, .0195], [.19, .036, .002], { r: .0006, corner: .012, up: 'z' }); k.box(pale, [0, .083, .0215], [.2, .012, .009], { r: .003 });
      k.near(1, () => { k.box(steel, [-.23, .055, .0205], [.06, .034, .0024], { r: .0006 }); k.print([-.23, .055, .0222], [.052, .028], PRINTS.plate, { paper: 0xc9c4b4 }); });
      if (out) {   // pulled out: its sides, and the ream in it
        for (const s of pair) k.box(grey, [s * .285, -.02, -out / 2], [.008, .15, out], { r: .002 });
        k.box(grey, [0, -.092, -out / 2], [.566, .008, out - .004], { r: .001 });
        k.box(paper, [.02, -.06, -out / 2 - .006], [.3, .052, out - .03], { r: .0012 });
        k.box(k.of('paper', 0xdedbd0, { grime: .2 }), [.027, -.0335, -out / 2 - .004], [.3, .001, out - .04], { r: 0, turn: [.03] });
        for (const s of pair) k.box(black, [.02 + s * .158, -.055, -out / 2], [.01, .07, .09], { r: .002 });
      }
    });
  }
  // the engine: wider than what it stands on, its corners round, a dark band where it sits and where it opens
  k.box(dark, [0, .612, -.04], [.66, .016, .57], { r: .002 });
  k.loft(shell, [{ y: .62, w: .745, d: .6, corner: .03, z: -.03 }, { y: .65, w: .79, d: .635, corner: .042, z: -.03 }, { y: .875, w: .792, d: .636, corner: .044, z: -.03 }, { y: .9, w: .78, d: .625, corner: .042, z: -.032 }], { r: .012 });
  k.box(dark, [0, .815, .2885], [.6, .006, .003], { r: 0 });
  // the front door, with a catch: the toner and the jams are behind it
  k.box(pale, [-.02, .715, .2895], [.58, .17, .008], { r: .0035, up: 'z', corner: .012 });
  k.box(dark, [.2, .77, .2945], [.085, .024, .002], { r: .0006, corner: .008, up: 'z' }); k.box(grey, [.2, .773, .296], [.07, .012, .004], { r: .0015 });
  k.near(1, () => { k.print([-.21, .755, .2942], [.11, .05], PRINTS.warning, { paper: 0xc9b25a }); k.print([.0, .675, .2942], [.09, .016], PRINTS.plate, { paper: 0x9a988e }); k.lock(steel, [.25, .665, .294], .014); });
  // the panel: a slope along the front of the top
  const tilt = -1.12;
  k.at([0, .917, .25], [0, tilt], () => {
    // (drawn standing up, then laid back: x along it, y up the slope, z out of it)
    k.box(shell, [0, 0, -.026], [.772, .118, .05], { r: .016, up: 'z', corner: .022 });
    k.box(grey, [.02, 0, .0001], [.715, .094, .004], { r: .001, corner: .008, up: 'z' });
    // the little screen, the number keys, the big green one and the one that stops it, lamps for the trays
    k.box(black, [-.215, .004, .003], [.146, .062, .006], { r: .002, corner: .004, up: 'z' }); k.box(k.of('mirrorglass', 0x3a5040, { grime: .6 }), [-.215, .004, .0072], [.126, .044, .0012], { r: 0 });
    k.near(2, () => k.print([-.215, .004, .0084], [.11, .034], PRINTS.table, { paper: 0x6f8a68 }));
    const cap = k.of('plastic', 0xd8d4c6, { grime: .7 });
    for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) k.box(cap, [-.06 + i * .024, .031 - j * .0205, .005], [.017, .0135, .008], { r: .0007 });
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) k.box(j ? cap : black, [.06 + i * .034, .018 - j * .032, .0045], [.024, .012, .007], { r: .0007 });
    k.lathe(k.of('gloss', 0x3f8a52, { wear: .8, grime: .5 }), [[.026, 0], [.026, .008, .003], [.02, .012, .004], [0, .0125]], { at: [.245, -.004, .001], turn: [0, PI / 2] });
    k.lathe(k.of('gloss', 0xa33a2c), [[.012, 0], [.012, .007, .002], [0, .0085]], { at: [.305, .018, .001], turn: [0, PI / 2] });
    k.near(1, () => { for (let i = 0; i < 5; i++) k.drum(k.of('gloss', i === 2 ? 0xc0602c : 0x2c3a2c), [.305, -.012 - 0 * i, .0022], .005, .002, { turn: [0, PI / 2] }); k.print([.14, .04, .0028], [.11, .011], PRINTS.handwriting, { paper: 0x7c7a72 }); k.print([-.335, -.01, .0028], [.05, .05], PRINTS.stamp, { paper: 0x8a8880 }); });
  });
  // the deck and the glass under its lid
  k.box(shell, [0, .912, -.085], [.775, .026, .5], { r: .008, corner: .024 });
  const lidY = .93, hinge = -.3, lidD = .43;
  if (open) {
    k.box(grey, [-.01, .9262, -.075], [.62, .004, .43], { r: .001, corner: .008 });
    k.box(k.of('mirrorglass', 0x26343a, { grime: .7 }), [-.01, .929, -.072], [.575, .0022, .39], { r: 0 });
    k.near(2, () => { k.box(steel, [-.306, .9295, -.072], [.012, .003, .39], { r: .0006 }); k.print([-.01, .9318, .128], [.5, .016], PRINTS.scale, { turn: [0, -PI / 2], paper: 0xc9c4b4 }); });
  }
  // the lid with its feeder, hinged at the back
  const skew = r.range(-.04, .04), drop = r.range(-.8, .8);
  k.at([0, lidY, hinge], [0, open ? -1.12 : 0], () => {
    const z = lidD / 2;
    k.box(shell, [-.01, .03, z], [.64, .054, lidD], { r: .016, corner: .03 });
    if (open) k.box(k.of('vinyl', 0xd8d6cc, { grime: .8 }), [-.01, -.0006, z + .004], [.575, .004, .375], { r: .0012, corner: .006 });
    // the feeder on it: the hump the paper goes round in, and the tray that waits for it, with its guides
    k.loft(pale, [{ y: .056, w: .17, d: .39, corner: .03, x: -.225, z }, { y: .098, w: .17, d: .39, corner: .034, x: -.225, z }, { y: .118, w: .12, d: .37, corner: .03, x: -.24, z }], { r: .012 });
    k.box(dark, [-.138, .07, z], [.004, .016, .34], { r: 0 });
    k.at([.05, .074, z], [0, 0, .09], () => {
      k.box(pale, [0, 0, 0], [.34, .01, .32], { r: .004, corner: .016 });
      for (const s of pair) k.box(grey, [.03, .013, s * .122], [.2, .017, .007], { r: .0025 });
      k.box(paper, [-.025, .0085, .006], [.27, .006, .21], { r: .0006, turn: [skew] });
    });
    k.near(1, () => { k.print([.245, .0585, z + .12], [.1, .05], PRINTS.warning, { turn: [0, -PI / 2], paper: 0xc0bcae }); });
  });
  for (const s of pair) k.drum(grey, [s * .25 - .01, .918, hinge - .012], .028, .03, { r: .004 });
  // on the left the tray the copies come out on; on the right the flap to feed by hand
  k.box(dark, [-.397, .765, -.03], [.004, .045, .36], { r: 0 });
  k.at([-.392, .735, -.03], [0, 0, -.16], () => {
    k.box(grey, [-.062, 0, 0], [.13, .009, .34], { r: .0035, corner: .02 });
    k.near(1, () => { for (const s of pair) k.box(grey, [-.06, .009, s * .166], [.12, .016, .006], { r: .002 }); });
    k.box(paper, [-.052, .0085, .012], [.12, .0036, .23], { r: .0004, turn: [.05] });
  });
  k.box(dark, [.397, .71, -.03], [.004, .03, .36], { r: 0 });
  k.at([.392, .688, -.03], [0, 0, .3], () => {
    k.box(grey, [.052, 0, 0], [.11, .008, .35], { r: .003, corner: .016 });
    for (const s of pair) k.box(black, [.04, .011, s * .12], [.08, .016, .008], { r: .002 });
  });
  k.box(grey, [.401, .83, -.03], [.012, .09, .3], { r: .005, up: 'x', corner: .016 });
  // the sides' slots for heat, and the back: a plate with its screws, the lead to the floor
  k.near(1, () => {
    k.vent(shell, [.3955, .79, -.22], [.12, .1], 8, { turn: [PI / 2] });
    k.vent(shell, [-.3955, .68, -.19], [.16, .06], 5, { turn: [-PI / 2] });
    k.at([0, .5, -.3265], [PI], () => { k.box(grey, [0, -.08, 0], [.5, .3, .006], { r: .001 }); for (const s of pair) for (const t of pair) k.screw(steel, [s * .23, -.08 + t * .13, .003], .009); k.vent(grey, [.1, -.04, .003], [.2, .1], 7); });
    k.box(black, [-.2, .3, -.334], [.09, .055, .014], { r: .003 });
  });
  k.cable(rubber, [[-.2, .29, -.338], [-.21, .16, -.37], [-.23, .02, -.385], [-.3, .007, -.37], [-.4, .007, -.3]], .012);
  if (open) k.near(2, () => { k.at([.26, .0006, .34], [drop], () => k.box(paper, [0, .0006, 0], [.21, .0012, .297], { r: 0 })); });
}

export const LIVED = {
  // Two columns of removal cartons on the floor: one high, or two, or one left open
  cartons: {
    size: [-.5, 0, -.46, .5, .9, .46],
    split(r) {
      const two = r.pick(pair), other = r() < .5 ? 2 : 0;
      return [[two * .245, r.range(-.015, .015), r.range(-.09, .09), 1], [-two * .245, r.range(-.02, .02), r.range(-.14, .14), other]];
    },
    shapes: 3, dress: (r) => [r.pick(CARDS)],
    make(k, { shape, r }) {
      const card = k.of('card', 0xffffff, { tint: 1, wear: 1.5, grime: .7 }), W = .45, H = .41, D = .44;
      if (shape === 1) {
        carton(k, r, { W, H, D, card, dent: .024, corner: 1, mark: 0xa98960 });
        k.at([r.range(-.018, .018), H + .0048, r.range(-.02, .012)], [r.range(-.13, .13)], () => carton(k, r, { W: .43, H: .405, D: .42, card: k.of('card', 0x9a7c52, { wear: 1.4, grime: .6 }), dent: .018, corner: 3, mark: 0x9a7c52 }));
      } else carton(k, r, { W, H: shape === 2 ? .37 : H, D: shape === 2 ? .42 : D, card, open: shape === 2, dent: .03, corner: 0, mark: 0xa98960 });
    },
  },
  // Boxes of files, stacked as high as somebody cared to: a column of 0: as many as there is height for, 1: a box fewer, the lid off the upper one
  archive: {
    size: (w, d, h) => (w > .5 ? [w + .1, h + .1, .5] : [.5, 1.3, .5]), sized: true,
    split(r, { w, h }) {
      const n = Math.max(1, Math.round(w / .44)), out = [];
      for (let i = 0; i < n; i++) { const q = r(); out.push([(i + .5) * w / n - w / 2 + r.range(-.012, .012), r.range(-.02, .02), r.range(-.08, .08), !i || q < .6 ? 0 : 1, .36, .42, h]); }
      return out;
    },
    shapes: 2, dress: (r) => [r.pick([0xb8976a, 0xc4a87c, 0xa88c64, 0xbdb6a2])],
    make(k, { shape, h, r }) {
      const card = k.of('card', 0xffffff, { tint: 1, wear: 1.5, grime: .7 }), white = k.of('paper', 0xd9d4c2, { grime: .4, wear: 0 }), W = .34, H = .285, D = .39, n = Math.max(1, Math.min(4, Math.round(h / .29)) - shape);
      for (let i = 0; i < n; i++) {
        const x = r.range(-.012, .012), z = r.range(-.014, .014), a = r.range(-.07, .07), top = i === n - 1 && shape === 1;
        k.at([x, i * (H + .0006), z], [a], () => archiveBox(k, r, i === 1 && shape === 0 ? k.of('card', 0x9a8058, { wear: 1.4, grime: .7 }) : card, white, W, H, D, top ? .045 : 0, top ? .12 : 0));
        if (top) k.at([x, i * (H + .0006) + H - .012, z], [a], () => { const buff = k.of('card', 0xc0a064, { grime: .6 }), paper = k.of('paper', PAPER, { grime: .3, wear: 0 }); for (let q = 0; q < 5; q++) { const u = -.09 + q * .044, up = r.range(.004, .026); k.box(q === 2 ? paper : buff, [u, up - .02, r.range(-.008, .008)], [.012, .06, D - .06], { r: .0012, turn: [0, 0, r.range(-.06, .06)] }); } });
      }
    },
  },
  copier: { size: [1.08, 1.12, .86], make(k, { r }) { copier(k, r, false); } },
  copieropen: { size: [-.54, 0, -.46, .54, 1.47, .58], make(k, { r }) { copier(k, r, true); } },
};
