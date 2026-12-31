// Crafted props (docs/models.md): the tables and counters of the mall, and what stands on them.
import { poly, rect } from './kit.js';
import { PRINTS } from './finishes.js';

const PI = Math.PI, pair = [-1, 1];
// the laminates of 1992, and the woods
const LAMINATE = [0xb3aea0, 0x537472, 0x7d4d4a, 0xc6bca2, 0x6f767a, 0x9a7a58], WOOD = [0xa27c54, 0x8c6646, 0xb4946c];

// Somebody's coffee left its ring: a flat thing of the same laminate, darker, a hair over the top
const rings = (k, W, D, h, r, on = 'laminate') => {
  const f = k.of(on, 0xa89078, { tint: 1, grime: .7 }), spots = Array.from({ length: 3 }, () => [r.range(-.34, .34) * W, r.range(-.34, .34) * D, r()]);
  k.near(0, () => { for (const [x, z, q] of spots) if (q < .55) k.lathe(f, [[.0385, h + .0007], [.0345, h + .0007]], { at: [x, 0, z] }); });
};

// One leg of cast iron: an 76 mm column on a foot of four arms, with a plate under the top to screw it to
const onFoot = (k, W, D, h) => {
  const iron = k.of('powder', 0x323335, { wear: 1.7, grime: .8 }), rubber = k.of('rubber', 0x2b2c2e), reach = Math.min(.36, Math.min(W, D) * .44);
  k.box(iron, [0, h - .0375, 0], [.34, .006, .052], { r: .001, corner: .004 }); k.box(iron, [0, h - .0395, 0], [.052, .009, .34], { r: .001, corner: .004 });
  k.lathe(iron, [[0, .06], [.04, .06, .002], [.038, .09], [.038, h - .075], [.052, h - .058, .008], [.066, h - .042], [0, h - .042]]);
  k.lathe(iron, [[0, .026], [.086, .03, .012], [.074, .078, .016], [.05, .098, .006], [.042, .112], [0, .112]]);
  k.ring(4, () => {
    k.tube(iron, [[0, .07, .05], [0, .044, .16, .09], [0, .03, reach]], .06, { section: [.066, .042, .014], up: [0, 1, 0], size: (t) => [1 - .38 * t, 1 - .42 * t] });
    k.lathe(rubber, [[0, 0], [.022, 0, .003], [.024, .008, .003], [.014, .012], [.014, .021], [0, .021]], { at: [0, 0, reach - .022] });
  }, PI / 4);
};

const tables = {
  // 0: a café table, laminate with an aluminium edge on a foot of cast iron. 1: a canteen table on four chromed legs, a lipping of wood round the top. 2: a kitchen table of solid boards
  table: (k, { shape, w, d, h, r }) => {
    const W = w > 1.2 ? w - .1 : w - .15, D = d > 1.2 ? d - .1 : d - .15;
    if (shape === 2) {
      const n = Math.max(4, Math.round(D / .17)), bw = D / n, shades = [0xffffff, 0xece6de, 0xf6f0e8, 0xe4ddd4];
      for (let i = 0; i < n; i++) k.box(k.of('wood', shades[(i + r.int(0, 1)) % 4], { tint: 2, wear: 1.4, grime: .5 }), [r.range(-.0015, .0015), h - .0155, (i - (n - 1) / 2) * bw], [W, .031, bw - .0016], { r: .0045, corner: .006 });
      const wood = k.of('wood', 0xe9e2da, { tint: 2, wear: 1.2 }), x = W / 2 - .085, z = D / 2 - .085;
      for (const s of pair) { k.box(wood, [0, h - .071, s * (z + .012)], [2 * x, .082, .022], { r: .003 }); k.box(wood, [s * (x + .012), h - .071, 0], [.022, .082, 2 * z], { r: .003 }); }
      for (const sx of pair) for (const sz of pair) {
        k.loft(k.of('wood', 0xf2ece4, { tint: 2, wear: 1.8, grime: .6 }), [{ y: .006, w: .04, d: .04, corner: .006, x: sx * (x + .008), z: sz * (z + .008) }, { y: h - .34, w: .052, d: .052, corner: .007, x: sx * (x + .004), z: sz * (z + .004) }, { y: h - .112, w: .064, d: .064, corner: .007, x: sx * x, z: sz * z }, { y: h - .0285, w: .064, d: .064, corner: .007, x: sx * x, z: sz * z }], { r: .004 });
        k.near(1, () => k.drum(k.of('rubber', 0x35302c), [sx * (x + .008), 0, sz * (z + .008)], .028, .008, { r: .002 }));
      }
      return;
    }
    const top = k.of(shape ? 'laminate' : 'melamine', 0xffffff, { tint: 1, wear: 1.3, grime: .65 });
    if (shape === 0) {
      k.box(top, [0, h - .016, 0], [W, .032, D], { r: .0045, corner: .05, side: k.of('brushed', 0xb0b2b0, { wear: 1.2, grime: .7 }) });
      k.near(1, () => k.box(k.of('dark', 0x2a2622), [0, h - .016, 0], [W + .0012, .004, D + .0012], { r: 0, corner: .0505 }));   // (the groove in the edge)
      k.box(k.of('board', 0x93714e), [0, h - .0335, 0], [W - .036, .005, D - .036], { r: .001, corner: .034 });
      onFoot(k, W, D, h);
    } else {
      const lip = k.of('varnish', 0xffffff, { tint: 2, wear: 1.7, grime: .6 }), rail = k.of('powder', 0x44443f, { wear: 1.5 }), chrome = k.of('chrome', 0xb4b6b8, { wear: 1.2 }), black = k.of('plastic', 0x2e2f31);
      k.box(top, [0, h - .014, 0], [W, .029, D], { r: .006, corner: .018, side: lip });
      k.box(k.of('board', 0x93714e), [0, h - .0305, 0], [W - .03, .005, D - .03], { r: .001 });
      const x = W / 2 - .062, z = D / 2 - .062;
      for (const s of pair) { k.box(rail, [0, h - .055, s * z], [2 * x - .03, .046, .022], { r: .003 }); k.box(rail, [s * x, h - .055, 0], [.022, .045, 2 * z - .03], { r: .003 }); }
      for (const sx of pair) for (const sz of pair) {
        k.tube(chrome, [[sx * (x + .012), .02, sz * (z + .012)], [sx * x, h - .032, sz * z]], .034);
        k.lathe(black, [[0, 0], [.02, 0, .003], [.0215, .03, .003], [.0185, .036], [0, .036]], { at: [sx * (x + .012), 0, sz * (z + .012)] });
        k.box(rail, [sx * (x - .012), h - .0358, sz * (z - .012)], [.07, .004, .07], { r: .001, corner: .018 });
      }
    }
    rings(k, W, D, h, r, shape ? 'laminate' : 'melamine');
  },

  // Table and four seats in one, bolted to the floor of a food court. 0: a square top and round seats, 1: a round top and seats with a little back
  mealtable: (k, { shape }) => {
    const h = .75, steel = k.of('powder', 0x3a3c3f, { wear: 1.7, grime: .8 }), top = k.of('melamine', 0xffffff, { tint: 2, wear: 1.3, grime: .7 }), lip = k.of('rubber', 0x2f2d2b, { wear: 1.2 }), seat = k.of('plastic', 0xffffff, { tint: 1, wear: 1.1, grime: .7 }), bolt = k.of('zinc', 0xa9adae, { grime: .8 });
    k.box(steel, [0, .006, 0], [.42, .012, .42], { r: .002, corner: .04 });
    for (const x of pair) for (const z of pair) { k.drum(bolt, [x * .165, .012, z * .165], .034, .004); k.screw(bolt, [x * .165, .0165, z * .165], .02, [0, -PI / 2], 'hex'); }
    k.lathe(steel, [[0, .012], [.072, .012, .004], [.062, .045, .012], [.047, .065], [.047, h - .07], [.06, h - .055, .008], [.075, h - .042], [0, h - .042]]);
    k.box(steel, [0, h - .0375, 0], [.56, .006, .06], { r: .001 }); k.box(steel, [0, h - .0395, 0], [.06, .009, .56], { r: .001 });
    if (shape === 0) {
      k.box(top, [0, h - .0165, 0], [.82, .033, .82], { r: .006, corner: .085, side: lip });
      k.box(k.of('board', 0x93714e), [0, h - .0345, 0], [.77, .005, .77], { r: .001, corner: .06 });
    } else {
      k.lathe(lip, [[.415, h - .034], [.437, h - .03, .005], [.437, h - .003, .005], [.425, h + .0006, .002], [.421, h - .002]]);
      k.lathe(top, [[0, h - .033], [.422, h - .033], [.422, h - .0004], [0, h - .0004]]);
    }
    k.ring(4, (i) => {
      // an arm out of the column low down and up under the seat
      k.tube(steel, [[0, .19, .045], [0, .19, .52, .11], [0, .405, .615]], .04, { section: [.052, .032, .008], up: [1, 0, 0] });
      k.box(steel, [0, .408, .615], [.15, .006, .15], { r: .001, corner: .02 });
      if (shape === 0) {
        k.lathe(seat, [[0, .411], [.145, .411, .01], [.182, .422, .012], [.188, .452, .011], [.171, .466, .009], [.152, .448, .012], [.11, .4435, .06], [0, .444]], { at: [0, 0, .615] });
        k.near(1, () => { for (let i = -2; i <= 2; i++) k.box(k.of('dark', 0x201c1a), [i * .027, .4442, .615 + .03], [.008, .0016, .05 - Math.abs(i) * .008], { r: 0 }); });
      } else {
        k.near(1, () => k.loft(seat, [{ y: .411, w: .33, d: .31, corner: .1, z: .615 }, { y: .428, w: .39, d: .365, corner: .14, z: .615 }, { y: .452, w: .392, d: .368, corner: .14, z: .615 }], { r: .009 }));
        k.beyond(2, () => k.box(seat, [0, .431, .615], [.38, .04, .355], { r: .012, corner: .1 }));
        k.tube(steel, [[0, .405, .6], [0, .405, .79, .05], [0, .672, .819]], .03, { section: [.044, .02, .006], up: [1, 0, 0] });
        k.at([0, .72, .824], [0, .14], () => {
          k.near(1, () => k.bend(([x, y, z]) => [x, y, z - 1.5 * x * x], .33, () => k.box(seat, [0, 0, 0], [.35, .17, .02], { r: .008, up: 'z', corner: .065 })));
          k.beyond(2, () => k.box(seat, [0, 0, -.015], [.35, .17, .02], { r: 0, up: 'z', corner: .065 }));
        });
      }
    }, 0);
  },
};

// ---------------------------------------------------------------- counters
// The front (+z) is where somebody stands to buy, the back where somebody stood to sell
// a framed end: stiles and rails standing a little proud of a panel, whose outer face is at x (s: which way is out)
const framed = (k, f, x, s, y0, y1, z0, z1, wide = .055, by = .007) => {
  const cx = x + s * (by / 2 - .0006);
  for (const z of [z0 + wide / 2, z1 - wide / 2]) k.box(f, [cx, (y0 + y1) / 2, z], [by, y1 - y0, wide], { r: .002, grain: 'y' });
  for (const y of [y0 + wide / 2, y1 - wide / 2]) k.box(f, [cx - s * .0005, y, (z0 + z1) / 2], [by - .0012, wide, z1 - z0 - 2 * wide + .004], { r: .002, grain: 'z' });
};
const carcass = (k, { w, d, h }, shape) => {
  const W = w - .0016, D = d - .024, T = .042, H = h - T, body = k.of('melamine', 0xffffff, { tint: 1, wear: 1.5, grime: .75 }), top = k.of('melamine', 0xffffff, { tint: 2, wear: 1.7, grime: .6 });
  const alu = k.of('brushed', 0xa8a9a6, { grime: .7 }), dark = k.of('rubber', 0x242425, { grime: .9 }), inner = k.of('melamine', 0xb9b2a0, { grime: .7 });
  // the worktop: a sheet bent over a rounded nose, standing out over the front and the ends, with a band of black round its edge
  k.side([0, 0, 0], () => k.extrude(top, poly(k, [[-D / 2, h, .004], [D / 2, h, .014], [D / 2, H, .01], [-D / 2, H, .003]]), W, { r: .001 }));
  k.box(dark, [0, h - .022, D / 2 + .001], [W - .002, .02, .005], { r: .002 });
  // the ends, set in from the ends of the top, each with a frame; between two metres of counter that makes a joint
  const X = W / 2 - .026, z0 = -D / 2 + .012, z1 = D / 2 - .052, front = D / 2 - .043;
  for (const s of pair) {
    k.box(body, [s * X, (.098 + H) / 2, (z0 + z1) / 2], [.018, H - .097, z1 - z0], { r: .0015 });
    framed(k, body, s * (X + .009), s, .1, H - .001, z0 + .002, z1 - .002);
    k.box(alu, [s * (X + .006), (.098 + H) / 2, front - .006], [.016, H - .099, .016], { r: .004, corner: .005 });
  }
  // the room for the toes, and the front, which stops short of the floor
  k.box(dark, [0, .05, -.02], [W - .13, .1, D - .17], { r: .002 });
  k.box(body, [0, .098 + (H - .097) / 2, front - .009], [2 * X + .004, H - .097, .018], { r: .0015 });
  k.box(alu, [0, .11, front - .0005], [2 * X - .012, .022, .006], { r: .002 });
  return { W, D, H, T, X, body, top, alu, dark, inner, front };
};
const staffSide = (k, c, w, h, r) => {
  const { W, D, H, X, inner } = c, z0 = -D / 2 + .018, z1 = D / 2 - .062, mid = (z0 + z1) / 2, deep = z1 - z0, I = 2 * X - .0165;
  k.box(inner, [0, .11, mid], [I, .018, deep], { r: .001 });
  k.box(inner, [0, H * .52, mid + .02], [I, .018, deep - .04], { r: .001 });
  k.box(inner, [0, (H + .11) / 2, z1 - .0005], [I - .002, H - .11, .004], { r: .001 });
  if (W > .7) {
    k.box(inner, [0, H - .075, z0 + .006], [I - .002, .13, .016], { r: .002 });
    k.handle(c.alu, [0, H - .07, z0 - .0012], .13, .022, .009, { turn: [PI] });
    k.box(inner, [r.range(-.02, .02), (H * .52 + .11) / 2, mid + .03], [.018, H * .52 - .12, deep - .06], { r: .001 });
  }
  const card = k.of('card', 0xa88a5e), bags = k.of('paper', 0x9a7a52, { grime: .3 }), paper = k.of('paper', 0xd8d4c6, { grime: .3 });
  const bx = r.range(-.28, -.1) * W, lift = r() < .5;
  k.box(card, [bx, .118 + .089, mid], [Math.min(.3, W * .3), .178, Math.min(deep * .55, W * .5)], { r: .003, turn: [r.range(-.2, .2)] });
  for (let i = 0; i < 9; i++) k.box(bags, [W * .22 + r.range(-.004, .004), H * .52 + .0105 + i * .0042, mid], [Math.min(.22, W * .3), .0038, deep * .6], { r: 0, turn: [r.range(-.05, .05)] });
  if (lift) k.lathe(paper, [[.018, 0], [.05, 0, .006], [.05, .1, .006], [.018, .1], [.018, 0]], { at: [W * .24, .1185, mid] });
};
// a moccasin or a court shoe, toe towards +z, left standing
const shoe = (k, f, sole, x, y, z, yaw) => k.at([x, y, z], [yaw], () => {
  const L = .25, n = [16, 10, 6, 4][k.lod], m = [8, 5, 3, 2][k.lod];
  k.loft(sole, [{ y: 0, w: .084, d: L - .004, corner: .04 }, { y: .012, w: .092, d: L, corner: .045 }, { y: .024, w: .092, d: L, corner: .045 }], { r: .003 });
  // the upper: rounded at the toe, open where the foot goes in
  k.grid(f, n, m, (i, j) => {
    const a = i / n * 2 * PI, t = j / m, c = Math.cos(a), s = Math.sin(a), back = Math.max(0, -c), R = 1 - .5 * t * t;
    const wd = .044 * (1 - .22 * t * Math.max(0, c) - .1 * t), ln = (L / 2 - .006) * (c > 0 ? 1 - t * t * .8 : 1 - t * .06), up = .022 + t * (.036 + .034 * back) + .006 * Math.sin(PI * t) * Math.max(0, c);
    return [s * wd * (1 - .05 * t), up, c * ln * (1 - .02 * t)];
  }, { wrap: true });
  k.near(1, () => {
    k.tube(k.of('leather', 0x2a211c), Array.from({ length: 12 }, (_, i) => { const a = i / 12 * 2 * PI, c = Math.cos(a), s = Math.sin(a); return [s * .032, c > 0 ? .058 : .092 - .02 * Math.max(0, c), c * (c > 0 ? .024 : .1)]; }), .006, { closed: true });
    k.box(f, [0, .068, .034], [.05, .006, .022], { r: .003, turn: [0, -.22] });
  });
});

const counters = {
  counter: (k, { shape, w, d, h, r }) => {
    if (w < .9 && shape > 2 || shape === 3 && d < .8) shape = 0;   // (a plinth or a checkout is never so small: a counter)
    if (shape === 3) {   // a plinth with shoes on it and their boxes under: a thick top that stands out, framed panels on three sides, a shelf in the fourth, a foot set well back
      const W = w - .06, D = d - .06, body = k.of('melamine', 0xffffff, { tint: 1, wear: 1.5, grime: .7 }), slab = k.of('melamine', 0xffffff, { tint: 2, wear: 1.6 }), alu = k.of('brushed', 0xa8a9a6), dark = k.of('rubber', 0x242425, { grime: .9 }), inner = k.of('melamine', 0xb9b2a0, { grime: .7 });
      const X = W / 2 - .05, Z = D / 2 - .05, y0 = .1, y1 = h - .058;
      k.box(dark, [0, y0 / 2 + .001, 0], [2 * X - .11, y0, 2 * Z - .11], { r: .002 });
      for (const s of pair) {
        k.box(body, [s * (X - .009), (y0 + y1) / 2, 0], [.018, y1 - y0, 2 * Z - .004], { r: .0015 });
        framed(k, body, s * X, s, y0 + .001, y1 - .001, -Z, Z);
      }
      k.box(body, [0, (y0 + y1) / 2, -Z + .012], [2 * X - .03, y1 - y0, .018], { r: .0015 });
      k.at([0, 0, -Z + .003], [PI / 2], () => framed(k, body, 0, 1, y0 + .002, y1 - .002, -X + .02, X - .02));
      // the open side: a board below, a shelf, and boxes
      k.box(inner, [0, y0 + .012, .006], [2 * X - .034, .02, 2 * Z - .03], { r: .0015 });
      k.box(inner, [0, y0 + (y1 - y0) * .52, -.004], [2 * X - .034, .018, 2 * Z - .06], { r: .0015 });
      const card = [k.of('card', 0x8a6a4a), k.of('card', 0x3d4a60), k.of('card', 0xc4bda8)];
      for (const [y, n] of [[y0 + .022, 3], [y0 + (y1 - y0) * .52 + .009, 2]]) {
        let x = -X + .06;
        for (let i = 0; i < n; i++) {
          const bw = r.range(.19, .23), bh = r.range(.1, .12), c2 = card[r.int(0, 2)], a = r.range(-.06, .06), gap = r.range(.01, .09);
          if (x + gap + bw > X - .06) break;
          k.box(c2, [x + gap + bw / 2, y + bh / 2 - .001, Z - .2], [bw - .008, bh, .3], { r: .002, turn: [a] });
          k.box(c2, [x + gap + bw / 2, y + bh - .012, Z - .2], [bw, .026, .308], { r: .003, turn: [a] });
          x += gap + bw + .012;
        }
      }
      k.box(alu, [0, y1 - .012, Z - .003], [2 * X - .002, .022, .008], { r: .002 });
      k.box(dark, [0, y1 + .006, 0], [2 * X - .016, .014, 2 * Z - .016], { r: .001 });
      k.box(slab, [0, h - .024, 0], [W, .046, D], { r: .01, corner: .024, side: k.of('rubber', 0x2c2d2f) });
      k.box(k.of('felt', 0x9a8c74, { grime: .7 }), [0, h - .0005, 0], [W - .14, .005, D - .14], { r: .0015, corner: .012 });
      const lea = [k.of('leather', 0x8a5a38, { wear: 1.4 }), k.of('leather', 0x3a3436, { wear: 1.4 }), k.of('leather', 0xb49470, { wear: 1.4 }), k.of('leather', 0x8c3a34, { wear: 1.2 })], sole = k.of('rubber', 0x4a3c30), a = r.int(0, 3), b = (a + 1 + r.int(0, 2)) % 4;
      const u = r.range(-.18, -.08), v = r.range(-.16, .1), q = Math.min(1, W / .9), y = h + .002;
      const a1 = r.range(-.15, .15) + .3, dv = r.range(-.05, .05), a2 = r.range(-.1, .25) + .3;
      shoe(k, lea[a], sole, u - .062, y, v, a1); shoe(k, lea[a], sole, u + .062, y, v + dv, a2);
      // one alone, on a little block of smoked plastic
      k.box(k.of('gloss', 0x6a5e56), [.2 * q, y + .045, -.14], [.14, .09, .2], { r: .004, turn: [-.5] });
      shoe(k, lea[b], sole, .2 * q, y + .0905, -.14, -.5);
      k.near(1, () => { k.at([.18 * q, y, Math.min(.2, D / 2 - .1)], [-.25], () => { k.box(k.of('card', 0xd9d4c0), [0, .031, 0], [.1, .062, .003], { r: .001, turn: [0, -.3] }); k.print([0, .032, .0035], [.08, .045], PRINTS.plate, { turn: [0, -.3] }); }); });
      return;
    }
    if (shape === 4) {   // a checkout: the belt, the plate of the scanner, the tray for what has been paid for
      const c = carcass(k, { w, d, h }, shape), { W, D, H, alu } = c, steel = k.of('steel', 0x9c9e9c, { grime: .7 }), belt = k.of('rubber', 0x2e3033, { grime: 1 });
      const x0 = -W / 2 + .05, x1 = x0 + W * .56;
      k.box(belt, [(x0 + x1) / 2, h + .0035, .01], [x1 - x0, .007, D - .13], { r: .003 });
      for (const s of pair) k.box(alu, [(x0 + x1) / 2, h + .014, .01 + s * (D / 2 - .057)], [x1 - x0 + .03, .028, .018], { r: .004 });
      for (const x of [x0 - .012, x1 + .012]) k.box(alu, [x, h + .0105, .01], [.022, .021, D - .1], { r: .006 });
      k.box(steel, [x1 + .13, h + .005, .01], [.2, .01, D - .12], { r: .002, corner: .02 });
      k.box(k.of('mirrorglass', 0x2a1616), [x1 + .13, h + .0115, .01], [.11, .003, .11], { r: .001, corner: .008 });
      // the far end is let down, for bags
      k.box(steel, [W / 2 - .07, h + .004, .01], [.11, .008, D - .1], { r: .002, corner: .014 });
      k.tube(alu, [[W / 2 - .12, h, D / 2 - .07], [W / 2 - .12, h + .05, D / 2 - .07, .02], [W / 2 - .02, h + .05, D / 2 - .07, .02], [W / 2 - .02, h, D / 2 - .07]], .01);
      // the bar that says where one basket ends
      k.box(k.of('plastic', 0xb9b3a0), [x0 + .28, h + .0195, -.01], [.035, .026, D - .17], { r: .008, turn: [r.range(-.3, .3)] });
      // and the lamp on its stick
      k.tube(alu, [[W / 2 - .056, h - .01, -D / 2 + .06], [W / 2 - .056, h + .7, -D / 2 + .06]], .026);
      k.box(k.of('opal', 0xc9b47a), [W / 2 - .056, h + .77, -D / 2 + .06], [.09, .14, .09], { r: .012 });
      k.box(k.of('plastic', 0x3a3c3e), [W / 2 - .056, h + .85, -D / 2 + .06], [.1, .022, .1], { r: .006 });
      k.box(alu, [0, H * .62, c.front + .003], [W - .006, .03, .008], { r: .003 }); k.box(c.dark, [0, H * .62, c.front + .006], [W - .008, .012, .006], { r: .002 });
      staffSide(k, c, w, h, r);
      return;
    }
    const c = carcass(k, { w, d, h }, shape), { W, H, X, alu, front, body } = c;
    // two leaves to a metre, with a gap you can put a finger in between them
    const halves = W > .7 ? [-1, 1] : [0], gap = .014, pw = (2 * X - .034 - gap * (halves.length - 1)) / halves.length, y0 = .15, y1 = H - .035;
    for (const s of halves) {
      const x = s * (pw + gap) / 2;
      if (shape === 0) {
        k.box(body, [x, (y0 + y1) / 2, front + .0036], [pw, y1 - y0, .009], { r: .003, up: 'z', corner: .006 });
        for (const y of [y1 - .06, y0 + .06]) { k.box(alu, [x, y, front + .0092], [pw - .004, .022, .005], { r: .002 }); k.box(c.dark, [x, y, front + .0112], [pw - .008, .006, .003], { r: .001 }); }
      } else if (shape === 1) {
        const inlay = k.of('melamine', 0xa8a29a, { tint: 1, wear: 1.3, grime: .7 });
        k.box(inlay, [x, (y0 + y1) / 2, front + .0022], [pw - .1, y1 - y0 - .1, .006], { r: .001 });
        for (const q of pair) { k.box(body, [x + q * (pw / 2 - .027), (y0 + y1) / 2, front + .0066], [.054, y1 - y0, .015], { r: .004 }); k.box(body, [x, (y0 + y1) / 2 + q * ((y1 - y0) / 2 - .027), front + .006], [pw - .1, .054, .0138], { r: .004 }); }
        k.near(1, () => { for (const q of pair) { k.box(alu, [x + q * (pw / 2 - .058), (y0 + y1) / 2, front + .0062], [.008, y1 - y0 - .108, .006], { r: .002 }); k.box(alu, [x, (y0 + y1) / 2 + q * ((y1 - y0) / 2 - .058), front + .0058], [pw - .124, .008, .0056], { r: .002 }); } });
      } else {
        const wood = k.of('veneer', 0xffffff, { tint: 2, wear: 1.4, grime: .6 }), n = Math.max(3, Math.round(pw / .085)), p = pw / n;
        for (let i = 0; i < n; i++) k.box(wood, [x + (i - (n - 1) / 2) * p, (y0 + y1) / 2, front + .0058], [p * .66, y1 - y0, .013], { r: .0055, up: 'y', corner: .005 });
      }
    }
    staffSide(k, c, w, h, r);
  },

  // Electronic, beige, with a drawer under it and a display on a stalk that faces the other way. +z is the side of whoever rings
  till: (k, { r }) => {
    const p = k.of('plastic', 0xffffff, { tint: 1, wear: .8, grime: .7 }), steel = k.of('powder', 0x8f8d84, { wear: 1.4 }), dark = k.of('dark', 0x151312), glass = k.of('mirrorglass', 0x14211b), black = k.of('plastic', 0x35363a);
    k.box(steel, [0, .057, 0], [.41, .1, .41], { r: .006, corner: .012 });
    k.box(dark, [0, .06, .2052], [.382, .078, .002], { r: 0 });
    k.box(steel, [0, .06, .209], [.372, .068, .012], { r: .003, up: 'z', corner: .006 });
    k.lock(k.of('chrome', 0xb4b6b7), [.0, .062, .215], .018);
    for (const x of pair) for (const z of pair) k.drum(k.of('rubber', 0x2c2d2f), [x * .175, 0, z * .175], .03, .009, { r: .002 });
    // the register on it: a wedge, its keys on the slope
    k.side([0, 0, 0], () => k.extrude(p, poly(k, [[-.175, .1065, .004], [.165, .1065, .004], [.185, .133, .016], [.02, .196, .02], [-.05, .212, .012], [-.175, .212, .016]]), .36, { r: .009 }));
    const slope = Math.atan2(.063, .165);
    k.at([0, .1665, .098], [0, slope], () => {
      k.box(black, [0, .0012, 0], [.31, .004, .145], { r: .001, corner: .006 });
      const cols = [0xd2ccba, 0xd2ccba, 0xd2ccba, 0xd2ccba, 0x8a8880, 0xb04a3a, 0xc4a040];
      k.near(1, () => { for (let j = 0; j < 4; j++) for (let i = 0; i < 9; i++) { const c = i < 3 ? 6 - (i === 1 ? 2 : i === 2 ? 5 : 0) : i > 6 ? (j === 3 ? 5 : 4) : 0; k.loft(k.of('plastic', cols[c % 7]), [{ y: .002, w: .025, d: .025, corner: .004, x: -.132 + i * .033, z: -.051 + j * .034 }, { y: .0105, w: .02, d: .02, corner: .004, x: -.132 + i * .033, z: -.052 + j * .034 }], { open: 'bottom', r: .001 }); } });
      k.beyond(2, () => k.box(k.of('plastic', 0xb9b4a4), [0, .006, 0], [.29, .009, .125], { r: .002 }));
    });
    // the operator's window, leaning back, and the lid of the paper roll
    k.at([-.075, .232, -.1], [0, -.35], () => { k.box(p, [0, 0, 0], [.17, .058, .03], { r: .008 }); k.box(glass, [0, .002, .0158], [.14, .034, .002], { r: .001, corner: .003 }); });
    k.lathe(p, [[0, 0], [.04, 0, .003], [.04, .1, .003], [0, .1]], { at: [.155, .212, -.085], turn: [0, 0, PI / 2] });
    k.box(k.of('paper', 0xe6e2d4, { wear: 0 }), [.105, .268, -.06], [.058, .085, .0012], { r: 0, turn: [0, .35, 0] });
    k.near(1, () => k.print([.105, .272, -.0585], [.05, .07], PRINTS.handwriting, { turn: [0, .35, 0] }));
    // and the customer's, on its stalk
    k.tube(black, [[0, .2, -.15], [0, .345, -.155]], .028);
    k.at([0, .362, -.155], [0], () => { k.box(p, [0, 0, 0], [.19, .055, .05], { r: .012 }); k.box(glass, [0, 0, -.0256], [.155, .034, .002], { r: .001, corner: .003 }); });
    if (r() < .5) k.lathe(k.of('chrome', 0xb4b6b7), [[0, 0], [.007, 0, .001], [.008, .008, .002], [0, .01]], { at: [.13, .212, .02] });
    k.cable(black, [[.1, .08, -.205], [.11, .02, -.235], [.16, .006, -.22], [.19, .005, -.25]], .007);
  },

  // What somebody left on a table of the food court: a tray, a paper cup, a paper
  tray: (k, { r }) => {
    const t = k.of('gloss', 0xffffff, { tint: 1, wear: 1.3, grime: .8 }), cup = k.of('paper', 0xdcd8ca, { wear: 0 });
    k.box(t, [0, .004, 0], [.42, .008, .31], { r: .003, corner: .045 });
    for (const s of pair) { k.tube(t, [[-.19, .012, s * .15], [.19, .012, s * .15]], .014); k.tube(t, [[s * .206, .012, -.125], [s * .206, .012, .125]], .014); }
    for (const x of pair) for (const z of pair) k.drum(t, [x * .186, .004, z * .13], .042, .013, { r: .005 });
    const cx = r.range(.04, .12), cz = r.range(-.07, .02), askew = r.range(-.5, .5);
    k.lathe(cup, [[0, .0085], [.027, .0085, .001], [.0355, .1, .0015], [.0385, .104, .0015], [.033, .103], [.026, .02], [0, .018]], { at: [cx, 0, cz] });
    k.near(1, () => { k.tube(k.of('gloss', 0xc8c4b8), [[cx, .02, cz], [cx + .055, .16, cz + .02]], .006); k.box(k.of('paper', 0xd2cdbb, { wear: 0 }), [-.07, .0095, .02], [.18, .0012, .22], { r: 0, turn: [askew] }); });
    k.wad(cup, [-.1, .035, -.05], .055);
  },
};

export const TABLES = {
  table: {
    size: (w, d, h) => [w, h, d], sized: true, shapes: 3, dress: (r) => [r.pick(LAMINATE), r.pick(WOOD)],
    split(r, { w, d, h }, n) { const k = w > 1.2 || d > 1.2 ? 2 : n % 2; return [[0, 0, r.range(-.05, .05) * (w < 1.2 ? 1 : .3), k, w, d, h]]; },
    make: tables.table,
  },
  mealtable: {
    size: [1.74, .84, 1.74], shapes: 2, dress: (r) => [r.pick([0xa0503e, 0x3a6b66, 0xa8853c, 0x4c5c78]), r.pick([0xc2bba6, 0xb4b0a4, 0x93a099])], make: tables.mealtable,
    // one food court has one kind of them (they are all asked for at the same height, mall-rooms.js)
    split(r, { h }) { return [[0, 0, 0, Math.round(h * 500) % 2]]; },
    with(r) { if (r() > .07) return []; const a = r.int(0, 3) * PI / 2; return [['tray', Math.sin(a) * .2 + r.range(-.04, .04), .7505, Math.cos(a) * .2, a + r.range(-.4, .4)]]; },
  },
  counter: {
    size: (w, d, h, shape) => [w, shape === 4 ? h + .87 : shape === 3 ? h + .2 : h, d + .012], sized: true, shapes: 5,
    dress: (r) => [r.pick([0x5c7b76, 0x7e4c4a, 0xb8ad92, 0x77797a, 0x9c7c5a, 0x50607a]), r.pick([0xc4bca6, 0x8d8a82, 0x9a7a58, 0x44464a])],
    split(r, { w, d, h }, n) {
      if (h <= .92 && w < 1.2 && d > .8) return [[0, 0, r.int(0, 3) * PI / 2, 3, w, d, h]];
      if (Math.abs(h - 1) < .02 && w > 1.3 && d < .8) return [[0, 0, 0, 4, w, d, h]];
      // metres of it, and half a metre over where there is that
      const out = [], full = Math.floor(w + .01), rest = w - full > .25 ? 1 : 0; let x = -w / 2;
      for (let i = 0; i < full + rest; i++) { const q = i < full ? 1 : .5; out.push([x + q / 2, 0, 0, n % 3, q, d, h]); x += q; }
      return out;
    },
    with(r, { w, d, h }) {
      const out = [];
      if (h > .97 && w > 1.3 && r() < .8) out.push(['till', Math.abs(h - 1) < .02 && d < .8 ? w * .3 : r.range(-.25, .25) * (w - .6), h, Math.abs(h - 1) < .02 && d < .8 ? -.02 : -Math.max(0, d / 2 - .25), PI + r.range(-.08, .08)]);
      return out;
    },
    make: counters.counter,
  },
  till: { size: [-.21, 0, -.26, .21, .4, .23], dress: (r) => [r.pick([0xcfc6aa, 0xc8c2b0, 0xb9b4a6])], make: counters.till },
  tray: { size: [.45, .18, .34], dress: (r) => [r.pick([0x6e2f2a, 0x2f4d44, 0x8a6a2e])], make: counters.tray },
};
