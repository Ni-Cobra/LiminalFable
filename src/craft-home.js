// Crafted props (docs/models.md): what the furniture shop had on its floor and the television shop on its tables.
import { poly, rect } from './kit.js';
import { PRINTS } from './finishes.js';

const PI = Math.PI, pair = [-1, 1];

// ---------------------------------------------------------------- wardrobes and chests of drawers
// The carcass: a plinth set back, sides, a top with a moulded edge, a back of thin board
const carcass = (k, W, D, h, wood, lip) => {
  const T = .022, dark = k.of('dark', 0x231a12);
  k.box(dark, [0, .04, -.012], [W - .1, .08, D - .1], { r: .002 });
  k.box(wood, [0, .075, D / 2 - .05], [W - .06, .034, .022], { r: .004 });
  for (const s of pair) k.box(wood, [s * (W / 2 - T / 2), .082 + (h - .128) / 2, -.006], [T, h - .128, D - .018], { r: .003, grain: 'y' });
  k.box(wood, [0, .094, -.006], [W - 2 * T + .002, T, D - .024], { r: .002 });
  k.box(lip, [0, h - .022, .0], [W + .03, .036, D + .02], { r: .011, corner: .012 });
  k.box(wood, [0, h - .048, -.004], [W + .006, .02, D - .006], { r: .004 });
  const n = Math.max(2, Math.round(W / .5)), bw = (W - 2 * T + .004) / n;
  for (let i = 0; i < n; i++) k.box(k.of('board', 0x836748, { grime: .8 }), [(i - (n - 1) / 2) * bw, .1 + (h - .16) / 2, -D / 2 + .012], [bw - .003, h - .16, .007], { r: .001 });
  return T;
};
// a panelled leaf (a door or the front of a drawer), its middle at the origin, its face at z = 0
const panel = (k, w, h, wood, lip, plain) => {
  k.box(wood, [0, 0, -.011], [w, h, .022], { r: .004, up: 'z', corner: .005, grain: h > w ? 'y' : 'x' });
  if (plain) return;
  const mw = w - .13, mh = h - .13;
  if (mw < .08 || mh < .05) return;
  k.box(wood, [0, 0, .0038], [mw - .07, mh - .07, .008], { r: .0035, up: 'z', corner: .006, grain: h > w ? 'y' : 'x' });
  k.near(1, () => { for (const s of pair) { k.box(lip, [0, s * mh / 2, .0062], [mw + .02, .02, .013], { r: .0055 }); k.box(lip, [s * mw / 2, 0, .0067], [.02, mh - .02, .0135], { r: .0055 }); } });
};
const knob = (k, brass, x, y, z) => k.lathe(brass, [[0, 0], [.012, 0, .001], [.007, .007, .004], [.008, .012], [.016, .018, .006], [.017, .026, .006], [0, .031]], { at: [x, y, z], turn: [0, PI / 2] });
const tag = (k, x, y, z) => {
  k.tube(k.of('canvas', 0xc4bca6), [[x, y, z], [x + .012, y - .05, z + .012], [x + .02, y - .09, z + .011]], .0025);
  k.box(k.of('card', 0xd9d2bc, { wear: 0, grime: .3 }), [x + .026, y - .12, z + .011], [.055, .08, .002], { r: .0005, turn: [0, 0, .14] });
  k.near(1, () => k.print([x + .026, y - .12, z + .0125], [.04, .06], PRINTS.plate, { turn: [0, 0, .14] }));
};

const WOODS = [0x9c744a, 0x825c3c, 0xb08a5e];
// One wardrobe of two doors, frame and panel, on a plinth with feet and under a cornice. Shapes 0 and 1: wood, 2 and 3: painted; 1 and 3 have a door ajar
const wardrobe = (k, { shape, w, d, h, r }) => {
  const painted = shape > 1, ajar = shape & 1, W = w - .075, D = Math.min(.58, d - .1), T = .024, zf = D / 2;
  const wood = painted ? k.of('melamine', 0xffffff, { tint: 1, wear: 1.7, grime: .65 }) : k.of('varnish', 0xffffff, { tint: 1, wear: 1.6, grime: .5, gloss: -.3 });
  const deep = painted ? k.of('melamine', 0xe6e2da, { tint: 1, wear: 1.4, grime: .75 }) : k.of('varnish', 0xd9cfc6, { tint: 1, wear: 1.4, grime: .6, gloss: -.3 });
  const brass = k.of('brass', 0xb09252, { grime: .45 }), dark = k.of('dark', 0x17110c), board = k.of('board', 0x8a6c4a, { grime: .8 });
  const y0 = .115, y1 = h - .12;
  // the plinth: a board with a shallow arch cut out of it, in front and at the ends, set in a little
  const foot = (len) => poly(k, [[-len / 2, 0, .004], [-len / 2 + .07, 0, .01], [-len / 2 + .12, .052, .03], [len / 2 - .12, .052, .03], [len / 2 - .07, 0, .01], [len / 2, 0, .004], [len / 2, y0 - .006, .002], [-len / 2, y0 - .006, .002]]);
  k.at([0, 0, zf - .022], [0], () => k.extrude(wood, foot(W - .004), .022, { r: .004 }));
  for (const s of pair) k.side([s * (W / 2 - .013), 0, -.013], () => k.extrude(wood, foot(D - .028), .022, { r: .004 }));
  k.box(wood, [0, y0 + .002, 0], [W + .014, .026, D + .012], { r: .009, corner: .009 });
  // the ends: two posts with a rail at the top, middle and foot, and a panel set back between them
  for (const s of pair) {
    const x = s * (W / 2 - T / 2);
    for (const z of pair) k.box(wood, [x, (y0 + y1) / 2 + .008, z * (D / 2 - .033)], [T, y1 - y0 - .014, .062], { r: .003, grain: 'y' });
    for (const y of [y0 + .062, h * .47, y1 - .036]) k.box(wood, [x - s * .0012, y, 0], [T - .003, y < h * .2 ? .1 : .07, D - .124], { r: .0025, grain: 'z' });
    k.box(deep, [x - s * .007, (y0 + y1) / 2, 0], [.008, y1 - y0 - .04, D - .12], { r: .001, grain: 'y' });
  }
  for (let i = 0, n = 4, bw = (W - 2 * T + .006) / 4; i < n; i++) k.box(board, [(i - 1.5) * bw, (y0 + y1) / 2 + .006, -D / 2 + .012], [bw - .003, y1 - y0 - .006, .008], { r: .001 });
  // the frieze and the cornice, stepping out
  k.box(wood, [0, y1 + .03, -.001], [W + .006, .058, D + .003], { r: .003 });
  k.loft(wood, [{ y: h - .064, w: W + .014, d: D + .012, corner: .004 }, { y: h - .052, w: W + .03, d: D + .024, corner: .006 }, { y: h - .03, w: W + .042, d: D + .034, corner: .008 }, { y: h - .016, w: W + .066, d: D + .052, corner: .008 }, { y: h, w: W + .068, d: D + .054, corner: .009 }], { r: .003 });
  // two doors let into the front, with a shadow all round each
  const dw = (W - 2 * T - .014) / 2, H = y1 - y0 - .03, cy = y0 + .016 + H / 2 + .006, st = Math.min(.075, dw * .2);
  const open = ajar ? (r() < .5 ? 0 : 1) : -1, how = r.range(.36, .5);
  const door = (side) => {
    // (its middle at x = 0, its face at z = 0; `side`: -1 hinged on the left)
    for (const s of pair) k.box(wood, [s * (dw / 2 - st / 2), 0, -.012], [st, H, .024], { r: .0035, grain: 'y' });
    const rails = [[-H / 2 + .065, .128], [-H * .07, .09], [H / 2 - .042, .082]];
    for (const [y, rh] of rails) k.box(wood, [0, y, -.0135], [dw - 2 * st + .004, rh, .023], { r: .003, grain: 'x' });
    for (const [a, b] of [[0, 1], [1, 2]]) {
      const lo = rails[a][0] + rails[a][1] / 2, hi = rails[b][0] - rails[b][1] / 2, ph = hi - lo, pw = dw - 2 * st, y = (lo + hi) / 2;
      k.box(deep, [0, y, -.017], [pw + .004, ph + .004, .008], { r: .001, grain: 'y' });
      // the moulding round the panel, and the raised field in it
      k.near(1, () => { for (const s of pair) { k.box(wood, [s * (pw / 2 - .006), y, -.0085], [.012, ph - .002, .009], { r: .0035 }); k.box(wood, [0, y + s * (ph / 2 - .006), -.009], [pw - .022, .012, .009], { r: .0035 }); } });
      k.box(deep, [0, y, -.0105], [pw - .08, ph - .08, .009], { r: .0042, up: 'z', corner: .006, grain: 'y' });
    }
    // the handle at the hand, a keyhole under it, the hinges
    const hx = -side * (dw / 2 - st / 2), hy = 1.04 - cy;
    k.lathe(brass, [[0, 0], [.016, 0, .001], [.014, .004, .002], [.006, .008], [.007, .014], [.017, .021, .006], [.018, .029, .007], [0, .036]], { at: [hx, hy, 0], turn: [0, PI / 2] });
    k.near(1, () => { k.box(brass, [hx, hy - .075, .001], [.02, .044, .002], { r: .0006, corner: .008, up: 'z' }); k.box(dark, [hx, hy - .078, .0024], [.005, .018, .0008], { r: 0 }); });
    k.near(1, () => { for (const y of [-H / 2 + .16, 0, H / 2 - .16]) { k.drum(brass, [side * (dw / 2 + .002), y - .034, .002], .011, .068, { r: .002 }); k.drum(brass, [side * (dw / 2 + .002), y + .034, .002], .007, .008, { r: .002 }); } });
  };
  for (let i = 0; i < 2; i++) {
    const side = i ? 1 : -1, cx = side * (dw / 2 + .003), hinge = side * (dw + .003);
    if (i === open) k.at([hinge, cy, zf - .002], [side * how], () => k.at([-side * dw / 2, 0, 0], [0], () => door(side)));
    else k.at([cx, cy, zf - .004], [0], () => { door(side); k.box(dark, [0, 0, -.036], [dw + .004, H + .014, .004], { r: 0 }); });
  }
  if (painted) k.box(brass, [0, y1 + .03, zf + .0012], [W - .12, .006, .004], { r: .0015 });
  // inside: the floor, a shelf, the rail and two hangers on it
  k.box(wood, [0, y0 + .022, -.006], [W - 2 * T + .002, .016, D - .05], { r: .001 });
  if (open >= 0) {
    k.box(deep, [0, h - .46, -.018], [W - 2 * T + .001, .02, D - .09], { r: .002, grain: 'x' });
    k.tube(k.of('chrome', 0xb6b8ba), [[-W / 2 + T - .004, h - .56, -.02], [W / 2 - T + .004, h - .56, -.02]], .022);
    for (const dx of [.07, .2]) {
      const x = (open ? 1 : -1) * dx, a = r.range(-.25, .25);
      k.at([x, h - .56, -.02], [PI / 2 + a], () => {
        k.tube(k.of('varnish', 0x9a7248), [[-.19, -.1, 0], [0, -.045, 0, .05], [.19, -.1, 0]], .018);
        k.tube(k.of('chrome', 0xaeb0b0), [[0, -.047, 0], [0, .012, 0], [.016, .022, 0], [.024, 0, 0]], .004);
      });
    }
    // and the price on a string from the other handle
    tag(k, (open ? -1 : 1) * .055, 1.04, zf + .03);
  }
};
const chest = (k, { w, d, h, r }) => {
  const W = w - .06, D = Math.min(.38, d - .12), wood = k.of('veneer', 0xffffff, { tint: 1, wear: 1.5, grime: .55 }), lip = k.of('varnish', 0xece4dc, { tint: 1, wear: 1.8 }), brass = k.of('brass', 0xa98a4e, { grime: .5 }), dark = k.of('dark', 0x1c150e);
  carcass(k, W, D, h, wood, lip);
  const y0 = .11, H = (h - .064 - y0) / 4, open = r.int(0, 3), out = r.range(.012, .03), zf = D / 2 - .0005;
  for (let i = 0; i < 4; i++) {
    const y = y0 + H * (i + .5), pull = i === open ? out : r() < .25 ? .004 : 0;
    k.at([0, y, zf + pull], [0, 0, 0], () => { panel(k, W - .046, H - .006, wood, lip, false); for (const s of pair) knob(k, brass, s * (W / 2 - .2), 0, H > .186 ? .0075 : -.001); if (pull > .02) k.box(wood, [0, -.012, -pull / 2 - .022], [W - .08, H - .05, pull + .004], { r: .002 }); });
    k.box(dark, [0, y, zf - .023], [W - .045, H - .002, .004], { r: 0 });
  }
};

// ---------------------------------------------------------------- televisions
// A tube in a box of dark plastic: the glass bulges, the back narrows round the neck of it
const set = (k, W, H, D, lit, portable) => k.at([0, .012, 0], [0], () => {
  const p = k.of('plastic', 0xffffff, { tint: 1, wear: .8, grime: .65 }), dim = k.of('plastic', 0x2a2b2e, { grime: .7 }), glass = lit ? k.of('glow', 0x2c3e4c) : k.of('mirrorglass', 0x141c1d, { grime: .8 }), chrome = k.of('chrome', 0xb4b6b7);
  const sw = W - (portable ? .085 : .1), sh = H - (portable ? .1 : .125), sy = H / 2 + (portable ? .014 : .022), zf = D / 2;
  // the front: a moulded frame round the glass
  k.at([0, H / 2, zf - .028], [0], () => k.extrude(p, rect(k, W, H, .022), .056, { r: .008, holes: [rect(k, sw, sh, .024, 0, sy - H / 2)], open: 'back' }));
  k.at([0, sy, zf - .016], [0, -PI / 2], () => k.loft(dim, [{ y: 0, w: sw - .01, d: sh - .01, corner: .022 }, { y: .016, w: sw + .001, d: sh + .001, corner: .025 }], { open: 'both' }));
  const n = [10, 6, 3, 2][k.lod];
  k.grid(glass, n, n, (i, j) => { const u = i / n * 2 - 1, v = j / n * 2 - 1; return [u * (sw / 2 - .004), sy + v * (sh / 2 - .004), zf - .006 - .012 * (u * u + v * v) * .8]; });
  k.box(k.of('dark', 0x101010), [0, sy, zf - .03], [sw + .012, sh + .012, .002], { r: 0 });
  // the back: a shell that narrows round the tube
  k.at([0, H / 2, zf - .05], [0, -PI / 2], () => k.loft(p, [{ y: 0, w: W - .008, d: H - .008, corner: .02 }, { y: D * .3, w: W - .02, d: H - .02, corner: .03 }, { y: D * .55, w: W * .74, d: H * .74, corner: .05, z: -.01 }, { y: D - .07, w: W * .56, d: H * .56, corner: .05, z: -.02 }], { r: .012, open: 'bottom' }));
  k.vent(p, [0, H * .76, -D / 2 + .09], [W * .5, .06], 7, { turn: [PI] });
  // under the glass: the speaker's slots, a row of buttons, a lamp
  k.vent(p, [portable ? -W * .2 : -W * .24, .03, zf + .0006], [W * .3, .034], 5);
  for (let i = 0; i < 4; i++) k.box(dim, [W * .1 + i * .024, .034, zf + .002], [.017, .01, .008], { r: .002 });
  k.box(k.of('gloss', lit ? 0x8a2c22 : 0x3a1a18), [W * .1 + .104, .034, zf + .0014], [.008, .005, .004], { r: .001 });
  k.near(1, () => k.box(k.of('brushed', 0x9c9a92), [0, sy - sh / 2 - .016, zf + .0008], [.05, .01, .002], { r: .0005 }));
  for (const x of pair) for (const z of pair) k.drum(dim, [x * (W / 2 - .045), -.012, z > 0 ? zf - .02 : zf - .085], .028, .0135, { r: .002 });
  if (portable) {
    k.tube(dim, [[-W * .26, H - .004, zf - .07], [-W * .24, H + .026, zf - .07, .02], [W * .24, H + .026, zf - .07, .02], [W * .26, H - .004, zf - .07]], .018, { section: [.022, .012, .004], up: [0, 0, 1] });
    k.tube(chrome, [[W / 2 - .05, H - .004, zf - .12], [W / 2 + .03, H + .16, zf - .17]], .005); k.drum(chrome, [W / 2 + .03, H + .158, zf - .17], .011, .01, { r: .003 });
  }
});
const recorder = (k, r) => {
  const p = k.of('plastic', 0xffffff, { tint: 1, wear: .8, grime: .65 }), dim = k.of('plastic', 0x25262a, { grime: .6 }), W = .43, H = .095, D = .33;
  k.box(p, [0, H / 2 + .012, 0], [W, H, D], { r: .006, corner: .01 });
  for (const x of pair) for (const z of pair) k.drum(dim, [x * (W / 2 - .04), 0, z * (D / 2 - .04)], .032, .014, { r: .003 });
  k.box(dim, [-.06, H * .5 + .03, D / 2 + .001], [.2, .026, .003], { r: .001 });
  k.box(k.of('mirrorglass', 0x152018), [.135, H * .5 + .028, D / 2 + .0012], [.12, .04, .003], { r: .001 });
  for (let i = 0; i < 5; i++) k.box(k.of('plastic', i ? 0x66686c : 0x8a3428), [-.14 + i * .05, .034, D / 2 + .002], [.034, .012, .006], { r: .002 });
  k.vent(p, [.1, H + .0125, -.04], [.14, .1], 8, { turn: [0, -PI / 2] });
  // tapes in their sleeves beside it, or on it
  const n = r.int(1, 3);
  for (let i = 0; i < n; i++) {
    const c = r.pick([0x35353c, 0x7c3a34, 0x30466a, 0xbdb6a2]), a = r.range(-.25, .25), x = r.range(-.12, .02), y = H + .012 + i * .0262;
    k.at([x, y, 0], [a], () => { k.box(k.of('card', c, { wear: 1.4 }), [0, .0132, 0], [.19, .025, .105], { r: .002 }); k.near(1, () => k.print([0, .0132, .0529], [.13, .017], PRINTS.handwriting)); });
  }
};

export const HOME = {
  // two of them side by side, one of which may have a door ajar. The paint and the woods are picked by the shape `put` came with
  wardrobe: {
    size: (w, d, h) => [w, h, d], sized: true, shapes: 4, dress: (r, n) => [n > 1 ? r.pick([0xcfc9b8, 0xb4bdb4, 0xc9c0ae]) : r.pick(WOODS)],
    split(r, { w, d, h }, n) { const style = n & 2, open = r() < .65 ? r.int(0, 1) : -1; return [-1, 1].map((s, i) => [s * w / 4, 0, r.range(-.012, .012), style + (i === open ? 1 : 0), w / 2, d, h]); },
    make: wardrobe,
  },
  chest: { size: (w, d, h) => [w, h, d], sized: true, dress: (r) => [r.pick(WOODS.slice(0, 3))], make: chest },
  // the table they stood on, lit from inside down its middle: two rows of sets back to back, with room between
  display: {
    size: (w, d, h) => [w, h + .56, d], sized: true, dress: (r) => [r.pick([0x6d7176, 0x8d8a80, 0x4c5560])],
    with(r, { w, d, h }) {
      const out = [], n = Math.max(1, Math.round(w / .74));
      for (const s of pair) for (let j = 0; j < n; j++) {
        if (r() < .38) continue;
        const q = r(), what = q < .4 ? 0 : q < .72 ? 1 : q < .94 ? 2 : 3;
        out.push(['television', (j - (n - 1) / 2) * (w / n) + r.range(-.06, .06), h, s * (d / 2 - (what === 1 ? .34 : .3)), (s > 0 ? 0 : PI) + r.range(-.2, .2), what]);
      }
      return out;
    },
    make(k, { w, d, h }) {
      const body = k.of('melamine', 0xffffff, { tint: 1, wear: 1.6, grime: .75 }), top = k.of('melamine', 0x55585c, { wear: 1.5, grime: .6 }), alu = k.of('brushed', 0xa8a9a6, { grime: .6 }), edge = k.of('rubber', 0x2c2d2f, { grime: .8 }), dark = k.of('dark', 0x131214), lit = k.of('opal', 0x40566c, { grime: .8 });
      const W = w - .04, D = d - .04, BW = W - .09, BD = D - .09, y0 = .1, y1 = h - .058;
      // a foot set well back, dark: room for the toes
      k.box(dark, [0, y0 / 2 + .002, 0], [BW - .16, y0, BD - .16], { r: .002 });
      for (const x of pair) for (const z of pair) k.drum(edge, [x * (BW / 2 - .12), 0, z * (BD / 2 - .12)], .05, .02, { r: .004 });
      // the body: panels between aluminium posts, a shadow between each and the next
      k.box(dark, [0, (y0 + y1) / 2, 0], [BW - .03, y1 - y0 - .006, BD - .03], { r: .001 });
      const run = (len, f) => { const n = Math.max(1, Math.round(len / .8)), p = (len - .05) / n; for (let i = 0; i < n; i++) f((i - (n - 1) / 2) * p, p - .008); };
      for (const s of pair) {
        run(BW, (x, q) => { k.box(body, [x, (y0 + y1) / 2 + .002, s * (BD / 2 - .011)], [q, y1 - y0 - .012, .018], { r: .003, up: 'z', corner: .004 }); k.near(1, () => k.box(alu, [x, y0 + .05, s * (BD / 2 - .0012)], [q - .012, .016, .004], { r: .0015 })); });
        run(BD, (z, q) => { k.box(body, [s * (BW / 2 - .011), (y0 + y1) / 2 + .002, z], [.018, y1 - y0 - .012, q], { r: .003, up: 'x', corner: .004 }); k.near(1, () => k.box(alu, [s * (BW / 2 - .0012), y0 + .05, z], [.004, .016, q - .012], { r: .0015 })); });
      }
      for (const x of pair) for (const z of pair) k.box(alu, [x * (BW / 2 - .014), (y0 + y1) / 2, z * (BD / 2 - .014)], [.03, y1 - y0, .03], { r: .008, corner: .01 });
      // the top, standing out over it all, with a black edge; and let into it the long pane that is lit
      k.box(dark, [0, y1 + .006, 0], [BW - .05, .014, BD - .05], { r: .001 });
      k.box(top, [0, h - .0235, 0], [W, .045, D], { r: .009, corner: .03, side: edge });
      const pw = W - .24, pd = Math.min(.34, D * .26), n = Math.max(1, Math.round(pw / .6));
      for (const s of pair) { k.box(alu, [0, h + .001, s * (pd / 2 + .012)], [pw + .05, .006, .02], { r: .002 }); k.box(alu, [s * (pw / 2 + .012), h + .0007, 0], [.02, .006, pd + .002], { r: .002 }); }
      for (let i = 0; i < n; i++) k.box(lit, [(i - (n - 1) / 2) * (pw / n), h + .0006, 0], [pw / n - .006, .004, pd], { r: .001 });
    },
  },
  // on a table that is lit from inside: a set of fourteen inches, one of twenty-one, a recorder with its tapes; now and then one is on, with nothing on it
  television: {
    size: [-.32, 0, -.32, .32, .52, .3], shapes: 4, dress: (r) => [r.pick([0x34353a, 0x505256, 0x6d6c68, 0x2e2c2c])],
    make(k, { shape, r }) {
      if (shape === 2) return recorder(k, r);
      if (shape === 1) set(k, .56, .46, .48, false, false); else set(k, .38, .32, .38, shape === 3, true);
    },
  },
};
