// Crafted props (docs/models.md): the mall's shelving, and the little that is still on it. A shelf unit is split into bays of a metre, and each
// bay into one of a few ways of being left: what is on it is part of it, so that the light that does not get in under a board does not get to the goods.
import { poly } from './kit.js';
import { PRINTS } from './finishes.js';

const PI = Math.PI, pair = [-1, 1];
const PACKS = [0x9c4438, 0x3b5e86, 0x4f7350, 0xc49a3e, 0xd8d2c0, 0x6c4a6e, 0x2f7270, 0xc0673a, 0x8c8a80];
const BINDINGS = [0x6a3430, 0x2f3d58, 0x41503a, 0x8a6a45, 0x35322f, 0xb3a68b, 0x6e4c36, 0x4d5d60, 0x87622f, 0x57323c];

// ---------------------------------------------------------------- what is left on a board
// First what there is, all of it from `r` and the same at every level of detail; then it is drawn. A thing: [kind, x, y, z, w, h, d, colour, other, yaw, lean]
// x: its middle; y: what it stands on; z: its middle. `board`: { x0, x1, y, back, front, high } is one board and the room over it
const goods = {
  // packets of something in a row, faced to the front, one or two of them gone
  cartons(r, out, b, x, room) {
    const w = r.range(.085, .17), h = Math.min(b.high, r.range(.16, .3)), d = r.range(.055, .09), n = Math.max(1, Math.min(Math.floor(room / (w + .006)), r.int(2, 5))), c = r.pick(PACKS), e = r.pick(PACKS), in_ = r() < .5 ? r.range(0, .05) : 0;
    for (let i = 0; i < n; i++) if (n < 3 || r() < .82) out.push(['carton', x + i * (w + .006) + w / 2, b.y, b.front - d / 2 - .012 - in_ - r.range(0, .006), w, h, d, c, e, r.range(-.05, .05)]);
    return n * (w + .006);
  },
  tins(r, out, b, x, room) {
    const d = r.range(.07, .1), h = Math.min(b.high, r.range(.085, .125)), n = Math.max(1, Math.min(Math.floor(room / (d + .004)), r.int(3, 6))), c = r.pick(PACKS), two = r() < .4 && 2 * h < b.high;
    for (let i = 0; i < n; i++) { const z = b.front - d / 2 - .014 - r.range(0, .012); if (r() < .86) { out.push(['tin', x + (i + .5) * (d + .004), b.y, z, d, h, d, c, 0, 0]); if (two && r() < .45) out.push(['tin', x + (i + .5) * (d + .004), b.y + h, z, d, h, d, c, 0, 0]); } }
    return n * (d + .004);
  },
  bottles(r, out, b, x, room) {
    const d = r.range(.062, .086), h = Math.min(b.high, r.range(.19, .29)), n = Math.max(1, Math.min(Math.floor(room / (d + .008)), r.int(2, 5))), c = r.pick([0xd8d4c6, 0x3f6a92, 0x5b8a58, 0xc58a3a, 0xa84a44, 0xbdb9ac]), e = r.pick([0xd9d6cc, 0x9c3a30, 0x2e4a66]);
    for (let i = 0; i < n; i++) if (r() < .84) out.push(['bottle', x + (i + .5) * (d + .008), b.y, b.front - d / 2 - .016 - r.range(0, .02), d, h, d, c, e, 0]);
    return n * (d + .008);
  },
  linen(r, out, b, x, room) {
    const w = Math.min(room, r.range(.2, .28)), d = Math.min(b.front - b.back - .05, r.range(.2, .27)), m = r.int(2, 5), c = r.pick([0xc8c1ae, 0x8d9a96, 0xa9786c, 0x6f7f95, 0xd6d0bf, 0xb3a06a]), t = r.range(.032, .045);
    for (let i = 0; i < m && (i + 1) * t < b.high; i++) out.push(['fold', x + w / 2 + r.range(-.006, .006), b.y + i * t, b.front - d / 2 - .02 + r.range(-.008, .008), w - r.range(0, .014), t, d, c, 0, r.range(-.06, .06)]);
    return w + .01;
  },
  rolls(r, out, b, x, room) {
    const d = r.range(.1, .12), h = Math.min(b.high, r.range(.21, .24)), n = Math.max(1, Math.min(Math.floor(room / (d + .006)), r.int(1, 4)));
    for (let i = 0; i < n; i++) out.push(['roll', x + (i + .5) * (d + .006), b.y, b.front - d / 2 - .02 - r.range(0, .05), d, h, d, 0xdcd8cc, 0, 0]);
    return n * (d + .006);
  },
  shoeboxes(r, out, b, x, room) {
    const w = Math.min(room, r.range(.26, .32)), d = Math.min(b.front - b.back - .03, r.range(.16, .2)), h = r.range(.1, .12), m = r.int(1, 3), c = r.pick([0xb8a077, 0x3d4a60, 0x7c3830, 0xc9c3b0, 0x44443f]), e = r.pick([0xc9c3b0, 0x35353a, 0xb0903c]);
    for (let i = 0; i < m && (i + 1) * h < b.high; i++) out.push(['shoebox', x + w / 2 + r.range(-.015, .015), b.y + i * h, b.front - d / 2 - .014, w, h, d, c, e, r.range(-.08, .08)]);
    return w + .012;
  },
  // one by itself, fallen over
  fallen(r, out, b, x, room) {
    const w = Math.min(room, r.range(.17, .26)), h = r.range(.05, .075), d = r.range(.1, .15), c = r.pick(PACKS), e = r.pick(PACKS);
    out.push(['flat', x + w / 2, b.y, (b.back + b.front) / 2 + r.range(-.02, .05), w, h, d, c, e, r.range(-.6, .6)]);
    return w + .03;
  },
};
// the ways a bay of steel is left: what there may be on a board of it. Two of them, or every bay in sight would be a draw call of its own
const LEFT = [
  ['cartons', 'linen', 'shoeboxes', 'rolls', 'cartons', 'fallen', '', ''],
  ['tins', 'bottles', 'tins', 'cartons', 'fallen', '', '', ''],
];
function stock(r, boards, kinds, least) {
  const out = [];
  let n = 0;
  boards.forEach((b) => {
    let x = b.x0 + .02 + r.range(0, .22);
    const first = r.pick(kinds) || (n < least ? kinds[0] : '');
    for (const kind of [first, r() < .22 ? r.pick(kinds) : '']) {
      if (!kind || b.x1 - x < .14) continue;
      x += goods[kind](r, out, b, x, b.x1 - x - .015) + r.range(.04, .3); n++;
    }
  });
  return out;
}
// (each finish is asked for once)
function draw(k, things) {
  const fin = new Map(), of = (name, c, o) => { const key = name + c; let f = fin.get(key); if (!f) fin.set(key, f = k.of(name, c, o)); return f; };
  for (const [kind, x, y, z, w, h, d, c, e, yaw = 0] of things) {
    if (k.lod > 1) { if (k.lod < 3 || (kind !== 'tin' && kind !== 'bottle' && kind !== 'fold')) k.box(of(kind === 'fold' ? 'terry' : kind === 'tin' ? 'zinc' : 'card', c), [x, y + h / 2, z], [w * .94, h, d * .94], { r: 0, turn: [yaw] }); continue; }
    k.at([x, y, z], [yaw], () => {
      // (from across a room a tin is a tin without its seams)
      if (k.lod && (kind === 'tin' || kind === 'bottle')) {
        const R = w / 2;
        if (kind === 'tin') { k.lathe(of('paper', c, { grime: .4 }), [[0, 0], [R - .002, 0], [R - .002, h], [0, h]]); }
        else { k.lathe(of('gloss', c, { grime: .6 }), [[0, 0], [R, 0], [R, h * .66, .02], [R * .42, h * .85], [0, h * .85]]); k.lathe(of('plastic', e), [[R * .48, h * .84], [R * .48, h], [0, h]]); }
        return;
      }
      if (kind === 'carton' || kind === 'flat') {
        k.box(of('card', c, { wear: 1.4, grime: .5 }), [0, h / 2, 0], [w, h, d], { r: .0025 });
        if (kind === 'carton') { k.box(of('card', e, { wear: 1.2 }), [0, h * .66, 0], [w + .0026, h * .2, d + .0026], { r: .0025 }); k.near(1, () => k.print([0, h * .3, d / 2 + .0004], [w * .74, h * .36], PRINTS.sticker, { paper: 0xd9d4c2 })); }
        else k.near(1, () => k.print([0, h + .0006, 0], [w * .7, d * .6], PRINTS.plate, { turn: [0, -PI / 2], paper: e }));
      } else if (kind === 'tin') {
        const R = w / 2;
        k.lathe(of('zinc', 0xb4b6b4, { grime: .5 }), [[0, .002], [R - .006, .002], [R - .001, 0, .001], [R - .001, .008, .001], [R - .007, .011], [R - .007, h - .012], [R - .001, h - .01, .001], [R - .001, h - .002, .001], [R - .005, h - .0016], [R - .007, h - .006], [0, h - .006]]);
        k.lathe(of('paper', c, { grime: .4 }), [[R - .0022, .013], [R - .0022, h - .014]]);
        k.near(1, () => k.lathe(of('paper', 0xd8d3c2, { grime: .4 }), [[R - .0006, h * .34], [R - .0006, h * .6]]));
      } else if (kind === 'bottle') {
        const R = w / 2;
        k.lathe(of('gloss', c, { grime: .6 }), [[0, .003], [R - .006, 0, .004], [R, .012, .006], [R, h * .66, .02], [R * .42, h * .8, .012], [R * .4, h * .87], [0, h * .87]]);
        k.lathe(of('plastic', e), [[R * .48, h * .865], [R * .48, h - .003, .003], [R * .3, h], [0, h]]);
        k.near(1, () => k.lathe(of('paper', 0xd8d3c2), [[R + .0013, h * .2], [R + .0013, h * .52]]));
      } else if (kind === 'fold') {
        k.box(of('terry', c, { grime: .3 }), [0, h / 2 - .0004, 0], [w, h - .0016, d], { r: k.lod ? 0 : Math.min(.013, h * .45), corner: k.lod ? .012 : .018 });
        k.near(1, () => k.box(of('terry', c, { grime: .5 }), [0, h / 2, d / 2 - .006], [w - .03, .004, .014], { r: .0015 }));
      } else if (kind === 'roll') {
        const R = w / 2;
        k.lathe(of('paper', c, { grime: .3, wear: 0 }), [[.02, .001], [R, 0, .008], [R, h, .008], [.02, h - .001], [.02, .001]]);
        k.near(1, () => k.lathe(of('card', 0x9a7a55), [[.0185, h + .0004], [.0185, .002]]));
      } else if (kind === 'shoebox') {
        k.box(of('card', c, { wear: 1.5 }), [0, (h - .026) / 2, 0], [w - .006, h - .026, d - .006], { r: .0015 });
        k.box(of('card', c, { wear: 1.5 }), [0, h - .016, 0], [w, .03, d], { r: .0025 });
        k.near(1, () => k.print([w * .24, h * .36, d / 2 - .0025], [w * .26, h * .42], PRINTS.barcode, { paper: e }));
      }
    });
  }
}

// ---------------------------------------------------------------- shelving of steel, as every shop had it: slotted uprights, a deck on feet with a kick plate,
// shelves on brackets with a rail for the prices. `back`: its sheet of back
function steelBay(k, { w, d, h }, variant, r) {
  const frame = k.of('powder', 0xffffff, { tint: 1, wear: 1.4, grime: .75 }), rail = k.of('powder', 0xffffff, { tint: 2, wear: 1.6, grime: .6 }), sheet = k.of('powder', 0xffffff, { tint: 1, wear: .7, grime: .85 }), dark = k.of('dark', 0x2a2824), cap = k.of('plastic', 0x45464a), strip = k.of('paper', 0xcfcabb, { wear: 0, grime: .5 });
  const zb = -d / 2 + .012, BD = d - .035, SD = Math.min(.37, d - .1), y0 = .17, n = Math.min(5, Math.max(2, Math.round((h - y0) / .39))), p = (h - y0 + .02) / n, W = w - .002, X = W / 2 - .016;
  for (const s of pair) {
    k.box(frame, [s * X, (h - .016) / 2 + .008, zb + .028], [.03, h - .032, .05], { r: .003 });
    k.box(cap, [s * X, h - .009, zb + .028], [.031, .018, .052], { r: .004 });
    k.box(frame, [s * X, .045, zb + .035 + (BD - .09) / 2], [.028, .042, BD - .07], { r: .002 });
    k.near(1, () => { for (const z of [zb + .03, zb + BD - .07]) k.drum(cap, [s * X, 0, z], .03, .026, { r: .003 }); });
    k.near(0, () => { for (let y = .24; y < h - .06; y += .1) k.box(dark, [s * X - s * .004, y, zb + .0534], [.006, .026, .001], { r: 0 }); });
  }
  // the back: sheets one over the other, with a swage along each
  const bh = h - .035 - y0, m = Math.max(1, Math.round(bh / .5)), bp = bh / m;
  for (let i = 0; i < m; i++) {
    k.box(sheet, [0, y0 + bp * (i + .5), zb + .008], [W - .05, bp - .005, .006], { r: .0015 });
    k.near(1, () => { for (const q of [-.28, .28]) k.box(sheet, [0, y0 + bp * (i + .5 + q), zb + .0115], [W - .11, .012, .004], { r: .002 }); });
  }
  // the deck at the foot, its lip and the plate set back under it
  k.box(frame, [0, y0 - .012, zb + BD / 2 + .006], [W - .064, .024, BD - .012], { r: .003 });
  k.box(rail, [0, y0 - .017, zb + BD + .002], [W - .064, .036, .008], { r: .0025 });
  k.box(frame, [0, .082, zb + BD - .045], [W - .064, .118, .008], { r: .002 });
  k.near(1, () => k.box(strip, [0, y0 - .016, zb + BD + .0067], [W - .074, .022, .0012], { r: 0 }));
  const boards = [{ x0: -W / 2 + .05, x1: W / 2 - .05, y: y0, back: zb + .02, front: zb + BD, high: p - .075 }];
  for (let i = 1; i < n; i++) {
    const y = y0 + i * p, front = zb + SD;
    k.box(frame, [0, y - .004, zb + .006 + (SD - .006) / 2], [W - .068, .008, SD - .006], { r: .0015 });
    k.box(rail, [0, y - .017, front + .0012], [W - .066, .038, .007], { r: .0022 });
    for (const s of pair) k.side([s * (W / 2 - .034), 0, 0], () => k.extrude(frame, poly(k, [[zb + .02, y - .006, 0], [front - .05, y - .006, .004], [front - .05, y - .018, .004], [zb + .032, y - .115, .01], [zb + .02, y - .115]]), .0032, { r: .0008 }));
    boards.push({ x0: -W / 2 + .045, x1: W / 2 - .045, y, back: zb + .02, front: front - .004, high: p - .07 });
    // the strip in the rail, the prices in it; one has come out at an end
    const loose = r() < .12, tags = [r.range(-.3, -.12), r.range(.06, .3)];
    k.at([loose ? r.range(-.05, .05) : 0, y - .017, front + .0054], [0, 0, loose ? r.range(-.05, .05) : 0], () => {
      k.near(2, () => k.box(strip, [0, 0, 0], [W - .09, .024, .0012], { r: 0 }));
      k.near(1, () => { for (const t of tags) k.print([t * W, 0, .0008], [.058, .02], PRINTS.barcode, { paper: 0xd9d4c4 }); });
    });
  }
  const things = stock(r, boards, LEFT[variant], 2);
  draw(k, things);
}

// ---------------------------------------------------------------- a stock room's racking: blue posts, orange beams, chipboard, great cartons
function rackBay(k, { w, d, h }, variant, r) {
  const post = k.of('powder', 0x46607c, { wear: 1.8, grime: .8 }), beam = k.of('powder', 0xb36a34, { wear: 1.8, grime: .7 }), deck = k.of('board', 0xa88c62, { grime: .7 }), dark = k.of('dark', 0x26221c), foot = k.of('zinc', 0x9a9e9e, { grime: .8 });
  const W = w - .004, D = d - .03, X = W / 2 - .025, Z = D / 2 - .022;
  for (const s of pair) {
    for (const t of pair) {
      k.box(post, [s * X, h / 2 + .002, t * Z], [.045, h - .004, .04], { r: .004 });
      k.box(foot, [s * X - s * .012, .003, t * Z], [.07, .006, .06], { r: .001 });
      k.near(0, () => { for (let y = .1; y < h - .05; y += .1) k.box(dark, [s * X, y, t * Z + t * .0204], [.012, .022, .001], { r: 0 }); });
    }
    // the ladder of each end: two bars across and one aslant
    for (const y of [.18, h - .16]) k.tube(post, [[s * X, y, -Z + .018], [s * X, y, Z - .018]], .018, { section: [.018, .018, .003] });
    k.tube(post, [[s * X, .2, -Z + .024], [s * X, h - .19, Z - .024]], .014, { section: [.014, .014, .002] });
  }
  const levels = []; for (let y = .14; y < h - .45; y += Math.max(.78, (h - .14) / Math.max(1, Math.round((h - .14) / .9)))) levels.push(y);
  const things = [];
  levels.forEach((y, i) => {
    for (const t of pair) k.box(beam, [0, y - .035, t * Z], [W - .095, .07, .032], { r: .006 });
    k.box(deck, [0, y + .0085, 0], [W - .1, .019, D - .03], { r: .0015 });
    const high = (levels[i + 1] ?? h + .1) - y - .1, q = r(), n = q < .24 ? 0 : q < .68 ? 1 : 2;
    let x = -W / 2 + .06;
    for (let j = 0; j < n; j++) {
      const bw = r.range(.24, Math.min(.44, W * .46)), bh = Math.min(high, r.range(.2, .46)), bd = Math.min(D - .08, r.range(.28, .42)), gap = r.range(.015, .2), yaw = r.range(-.1, .1), z = r.range(-.03, D / 2 - .06 - bd / 2);
      if (x + gap + bw > W / 2 - .05) break;
      things.push([x + gap + bw / 2, y + .018, z, bw, bh, bd, yaw, r()]); x += gap + bw + .012;
    }
  });
  if (r() < .5 && h > 1.4) { const fw = Math.min(.42, W * .58); things.push([r.range(-1, 1) * Math.max(0, W / 2 - fw / 2 - .09), 0, r.range(-.04, .05), fw, r.range(.22, .3), Math.min(.32, D - .14), r.range(-.2, .2), r()]); }
  cartonsOfStock(k, things);
}
// brown cartons with their tape, a label, and now and then their flaps up
function cartonsOfStock(k, things) {
  const card = k.of('card', 0xa98960, { wear: 1.5, grime: .6 }), other = k.of('card', 0x93774f, { wear: 1.5, grime: .7 }), tape = k.of('gloss', 0x7a6444, { wear: .6 });
  for (const [x, y, z, w, h, d, yaw, q] of things) k.at([x, y, z], [yaw], () => {
    const f = q < .5 ? card : other;
    k.box(f, [0, h / 2, 0], [w, h, d], { r: .006 });
    if (k.lod > 2) return;
    if (q < .82) { k.box(tape, [0, h + .0004, 0], [.052, .0016, d + .0014], { r: 0 }); for (const s of pair) k.box(tape, [0, h - .05, s * (d / 2 + .0004)], [.052, .1, .0016], { r: 0 }); }
    else for (const s of pair) { k.at([0, h - .002, s * (d / 2 - .002)], [0, s * -.45], () => k.box(f, [0, .062, 0], [w - .006, .125, .004], { r: .001 })); k.at([s * (w / 2 - .002), h - .002, 0], [0, 0, s * -.42], () => k.box(f, [0, .062, 0], [.004, .125, d - .012], { r: .001 })); }
    k.near(1, () => { if (q < .66) k.print([-w * .28, h * .52, d / 2 + .0006], [Math.min(.12, w * .34), .09], q < .3 ? PRINTS.barcode : PRINTS.stamp, { paper: 0xd8d2bf }); });
  });
}

// ---------------------------------------------------------------- shelving of wood
// One book: a case with a round spine, the leaves showing at the top, a label. `lean`: how far over it stands, about its foot on the left
function book(k, fin, x, y, z, t, H, dp, c, lean, q, flat = false) {
  k.at([x, y, z], [0, 0, lean], () => {
    if (k.lod > 1) { k.box(fin(c), [t / 2, H / 2, 0], [t - .001, H, dp], { r: 0 }); return; }
    k.at([t / 2, (H - .007) / 2, 0], [0, -PI / 2], () => k.extrude(fin(c), poly(k, [[-t / 2 + .0004, dp / 2, .0012], [t / 2 - .0004, dp / 2, .0012], [t / 2 - .0004, -dp / 2 + .007, .006], [t * .24, -dp / 2, .012], [-t * .24, -dp / 2, .012], [-t / 2 + .0004, -dp / 2 + .007, .006]]), H - .007, { r: .0016 }));
    if (!lean && !flat) k.box(fin(0xd6ceb6, 'paper'), [t / 2, H - .0095, -.006], [t - .0075, .012, dp - .024], { r: 0 });   // (the leaves, standing a little over the boards of the case)
    k.near(1, () => { if (q < .7) k.box(fin(q < .35 ? 0xc8b98e : 0xb09a5c, 'paper'), [t / 2, H * (q < .5 ? .74 : .6), dp / 2 + .0012], [t * .46, H * (q < .2 ? .07 : .16), .0012], { r: 0 }); });
  });
}
// the books on one board: [x, y, z, t, H, depth, colour, lean, q] of each. from..to: the room there is
function books(r, out, b, x, to, style) {
  const fits = () => Math.min(b.high, r.range(.18, .29)), deep = b.front - b.back - .045;   // (no deeper than there is board for)
  if (style === 'stack') {
    const w = r.range(.17, .24); let y = b.y; x = Math.min(x, b.x1 - w - .012);
    for (let i = r.int(2, 4); i > 0; i--) { const t = r.range(.02, .045), H = w - r.range(0, .03), dp = Math.min(deep, r.range(.14, .18)); if (y + t > b.y + b.high) break; out.push(['lying', x + w / 2 + r.range(-.012, .012), y, b.front - dp / 2 - .025 + r.range(-.01, .01), t, H, dp, r.pick(BINDINGS), r.range(-.09, .09), r()]); y += t; }
    return x + w + .03;
  }
  if (style === 'one') { const t = r.range(.028, .045), H = fits(), a = r.range(.22, .34); x = Math.min(x, b.x1 - H * Math.sin(a) - t - .006); out.push(['book', x + H * Math.sin(a), b.y, b.front - .1, t, H, .16, r.pick(BINDINGS), a, r()]); return x + H * Math.sin(a) + t + .03; }
  // a run of them, those of a set of one height and colour; the last may lean on the rest
  let set = 0, c = 0, H = 0, dp = 0, last = 0, end = x;
  while (end < to - .05) {
    if (!set--) { set = r() < .25 ? r.int(2, 4) : 0; c = r.pick(BINDINGS); H = fits(); dp = Math.min(deep, r.range(.14, .2)); }
    const t = r.range(.018, .046); if (end + t > to) break;
    out.push(['book', end, b.y, b.front - dp / 2 - .02 - r.range(0, .014), t, H - r.range(0, set ? .002 : .01), dp, c, 0, r()]); end += t + .0012; last = H;
  }
  if (end < to - .02 && last && r() < .65) {
    const t = r.range(.022, .034), h = fits(), a = r.range(.18, .32), x2 = end + Math.sin(a) * Math.min(h, last) + .001;
    if (x2 + t < b.x1) { out.push(['book', x2, b.y, b.front - .11, t, h, .165, r.pick(BINDINGS), a, r()]); end = x2 + t; }
  }
  return end + .02;
}
function drawBooks(k, list) {
  const made = new Map(), fin = (c, name = 'canvas') => { const key = name + c; let f = made.get(key); if (!f) made.set(key, f = name === 'paper' ? k.of('paper', c, { wear: 0, grime: .7 }) : k.of('leather', c, { wear: 1.3, grime: .5, gloss: -.2 })); return f; };
  if (k.lod > 2) { for (const [kind, x, y, z, t, H, dp, c] of list) if (kind === 'book' && t > .03) k.box(fin(c), [x + t / 2, y + H / 2, z], [t * 1.3, H, dp], { r: 0 }); return; }
  for (const [kind, x, y, z, t, H, dp, c, a, q] of list) {
    if (kind === 'book') book(k, fin, x, y, z, t, H, dp, c, a, q);
    else k.at([x, y, z], [a], () => k.at([H / 2, 0, 0], [0, 0, PI / 2], () => book(k, fin, 0, 0, 0, t, H, dp, c, 0, q, true)));
  }
}
const SHELVED = [['run', 'run', '', 'stack', '', ''], ['run', 'stack', 'one', '', '', '']];
function library(r, out, boards, variant) {
  let n = 0;
  boards.forEach((b, i) => {
    const style = (i === 1 || i === 3) && variant === 0 ? 'run' : r.pick(SHELVED[variant]) || (n < 2 ? 'stack' : '');
    if (!style) return;
    n++;
    const x = b.x0 + r.range(.004, style === 'run' && r() < .6 ? .03 : Math.min(.3, (b.x1 - b.x0) * .3));
    const end = books(r, out, b, x, style === 'run' ? Math.min(b.x1, x + r.range(.22, .75)) : b.x1, style);
    if (style === 'run' && b.x1 - end > .25 && r() < .3) books(r, out, b, end + .05, b.x1, 'stack');
  });
}
// A bay of bookcase, `open`: a low one to stand in the middle of the floor, with books from both sides
function woodBay(k, { w, d, h }, variant, r, open) {
  // (a unit of the middle of the floor has the colours of the steel ones: its wood is its own)
  const tint = open ? 0 : 1, wood = k.of('veneer', open ? 0x96744e : 0xffffff, { tint, wear: 1.5, grime: .6 }), lip = k.of('varnish', open ? 0x86643f : 0xece4dc, { tint, wear: 1.8 }), back = open ? k.of('board', 0x6b5038, { grime: .8 }) : k.of('veneer', 0xcfc2b4, { tint, grime: .8 }), brass = k.of('brass', 0xa98a4e), dark = k.of('dark', 0x231a12);
  const W = w - .003, D = open ? d - .05 : Math.min(.34, d - .1), zb = open ? -D / 2 : -d / 2 + .008, zf = zb + D, mid = zb + D / 2, T = .022, inner = W / 2 - T;
  // (a unit that stands in the middle of the floor is seen at its ends: framed panels there, on a foot set back all round)
  const foot = open ? .09 : 0, out = open ? .008 : 0;
  for (const s of pair) {
    k.box(wood, [s * (W / 2 - T / 2 - out), foot + (h - foot - .002) / 2, mid], [T, h - foot - .002, D - (open ? .004 : 0)], { r: .0025, grain: 'y' });
    k.near(0, () => { for (const z of [zb + .06, zf - .055]) for (let y = .24; y < h - .2; y += .16) k.box(dark, [s * (inner - out - .0004), y, z], [.001, .007, .007], { r: 0 }); });
    if (open) {
      const x = s * (W / 2 - out / 2 - .0006);
      for (const z of [zb + .032, 0, zf - .032]) k.box(lip, [x, foot + (h - foot - .03) / 2, z], [out + .0008, h - foot - .034, .056], { r: .0025, grain: 'y' });
      for (const y of [foot + .035, h * .52, h - .072]) k.box(lip, [x - s * .0006, y, mid], [out - .0022, .06, D - .11], { r: .0025, grain: 'z' });
    }
  }
  k.box(wood, [0, h - .05, mid - .002], [W - 2 * T + .003 - 2 * out, T, D - .007], { r: .002, grain: 'x' });
  if (open) { k.box(k.of('dark', 0x17100b), [0, h - .034, 0], [W - .05, .012, D - .02], { r: .001 }); k.box(lip, [0, h - .016, 0], [W + .001, .032, D + .044], { r: .008 }); }
  else k.box(lip, [0, h - .02, mid + .0072], [W + .001, .032, D + .012], { r: .007 });
  if (open) k.box(dark, [0, foot / 2 + .001, 0], [W - .09, foot, D - .12], { r: .002 });
  else k.box(wood, [0, .034, zf - .032], [W - 2 * T + .002, .066, .016], { r: .002, grain: 'x' });
  if (open) k.box(wood, [0, foot + .004, 0], [W - 2 * T - 2 * out + .002, .02, D - .008], { r: .002, grain: 'x' });
  // the back: hardboard pinned on; one has come away at a corner. A low one has it down its middle
  const n = Math.min(open ? 3 : 7, Math.max(2, Math.round((h - .12) / .37))), low = open ? foot + .014 : .066, p = (h - .06 - low) / n;
  if (open) k.box(back, [0, (h - .06 + low) / 2, 0], [W - 2 * T - 2 * out + .002, h - .064 - low, .008], { r: .001 });
  else {
    k.box(back, [0, (h - .045 + .066) / 2, zb + .004], [W - 2 * T + .004, h - .112, .006], { r: .001 });
  }
  const boards = [];
  for (let i = 0; i < n; i++) {
    const y = low + i * p + (open && !i ? .001 : T), high = p - T - .022;
    if (open) for (const s of pair) {
      if (!i) continue;
      k.box(wood, [0, y - T / 2, s * (D / 4)], [W - 2 * T - 2 * out - .0016, T, D / 2 - .012], { r: .002, grain: 'x' });
      k.box(lip, [0, y - T / 2, s * (D / 2 - .0055)], [W - 2 * T - 2 * out - .0024, T + .003, .007], { r: .0025 });
    } else {
      k.box(wood, [0, y - T / 2, mid], [W - 2 * T - .0016, T, D - .0178], { r: .002, grain: 'x' });
      k.box(lip, [0, y - T / 2, zf - .0075], [W - 2 * T - .0024, T + .003, .008], { r: .0028 });
      k.near(0, () => { for (const s of pair) for (const z of [zb + .06, zf - .055]) k.tube(brass, [[s * inner, y - T - .002, z], [s * (inner - .012), y - T - .002, z]], .006); });
    }
    boards.push({ x0: -inner + out + .004, x1: inner - out - .004, y, back: open ? .008 : zb + .01, front: open ? D / 2 - .01 : zf - .012, high });
  }
  const list = [];
  library(r, list, boards, variant);
  if (open) { const other = []; library(r, other, boards.slice(0, 2), 1); drawBooks(k, list); k.at([0, 0, 0], [PI], () => drawBooks(k, other)); }
  else drawBooks(k, list);
}

// ---------------------------------------------------------------- which bays make up a unit
// metres of it, and half a metre over where there is that: [middle, width] of each
function bays(w) {
  const out = [], full = Math.floor(w + .01), half = w - full > .25; let x = -w / 2;
  for (let i = 0; i < full + (half ? 1 : 0); i++) { const q = i < full ? 1 : .5; out.push([x + q / 2, q]); x += q; }
  return out;
}
const DEEP = .9, TALL = 2.4;
const PAINT = [0xc6c1b0, 0xaeb0aa, 0xd0ccc0, 0x93978f], RAILS = [0x8c3f36, 0x385674, 0x44684f, 0xa98a40];
const size = (w, d, h) => [w, h, d];
// Shelving is made in a few heights whatever height it is asked for at: every height is a model of its own
const bay = (r, q) => (q < 1 ? 1 : r() < .55 ? 0 : 1);

export const SHELVES = {
  // the mall's, against its walls: steel, or racking where it goes up to the ceiling. 0 and 1: steel, 2: racking
  retail: {
    size, sized: true, shapes: 3, dress: (r) => [r.pick(PAINT), r.pick(RAILS)],
    split(r, { w, d, h }) { return bays(w).map(([x, q]) => (h >= TALL ? [x, 0, 0, 2, q, d, 2.9] : [x, 0, 0, bay(r, q), q, d, 2])); },
    make(k, { shape, w, d, h, r }) { if (shape > 1) rackBay(k, { w, d, h }, shape, r); else steelBay(k, { w, d, h }, shape, r); },
  },
  bookcase: {
    size, sized: true, shapes: 2, dress: (r) => [r.pick([0x9b7650, 0x7d5a3c, 0xae8e66, 0x6d4c36])],
    split(r, { w, d }) { return bays(w).map(([x, q]) => [x, 0, 0, bay(r, q), q, d, 2.2]); },
    make(k, { shape, w, d, h, r }) { woodBay(k, { w, d, h }, shape, r, false); },
  },
  // in the middle of the floor. 0 and 1: steel (two rows back to back where it is a metre deep), 2: racking, 3: a low wooden one for books
  shelf: {
    size, sized: true, shapes: 4, dress: (r) => [r.pick(PAINT), r.pick(RAILS)],
    split(r, { w, d, h }) {
      const list = bays(w), H = h < 1.8 ? 1.6 : 2;
      if (h >= TALL) return list.map(([x, q]) => [x, 0, 0, 2, q, d, 2.9]);
      if (d > DEEP) return list.flatMap(([x, q]) => [1, -1].map((s) => [x * s, s * d / 4, s > 0 ? 0 : PI, bay(r, q), q, d / 2, H]));
      if (Math.abs(h - 1.6) < .06) return list.map(([x, q]) => [x, 0, 0, 3, q, d, 1.6]);
      return list.map(([x, q]) => [x, 0, 0, bay(r, q), q, d, H]);
    },
    make(k, { shape, w, d, h, r }) { if (shape === 3) woodBay(k, { w, d, h }, 0, r, true); else if (shape === 2) rackBay(k, { w, d, h }, shape, r); else steelBay(k, { w, d, h }, shape, r); },
  },
};
