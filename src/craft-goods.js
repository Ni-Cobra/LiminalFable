// Crafted props (docs/models.md): the cinema's seats, the suitcases of the luggage shop, the baskets by the doors and the bottle somebody left.
import { poly, rect } from './kit.js';
import { PRINTS } from './finishes.js';

const PI = Math.PI, pair = [-1, 1];

// ---------------------------------------------------------------- one seat of a row
// Half a metre of it: the standard at its left with the arm (`end`: and at its right), the back in its shell, the seat tipped up, or down (`down`)
const seat = (k, down, end) => {
  const plush = k.of('weave', 0xffffff, { tint: 1, grime: .7, wear: 1.3 }), shell = k.of('powder', 0x35302f, { wear: 1.6, grime: .8 }), wood = k.of('varnish', 0x7a5638, { wear: 1.8 });
  const iron = k.of('powder', 0x2a282a, { wear: 1.5, grime: .9 });
  // the standards: cast iron, a foot bolted down, a neck, the arm of wood on it
  for (const s of end ? [-1, 1] : [-1]) {
    const x = s * .2475;
    k.side([x, 0, 0], () => k.extrude(iron, poly(k, [[-.2, 0, .004], [.14, 0, .004], [.13, .045, .03], [.045, .1, .05], [.04, .42, .02], [.13, .55, .04], [.14, .6, .01], [-.14, .6, .01], [-.1, .45, .05], [-.11, .1, .05], [-.19, .04, .02]]), .03, { r: .006 }));
    k.box(wood, [x, .622, .025], [.052, .042, .35], { r: .017, corner: .024, up: 'y' });
    k.near(0, () => { for (const z of [-.16, .1]) k.screw(k.of('zinc', 0x9a9c9c), [x, .006, z], .016, [0, -PI / 2], 'hex'); });
  }
  if (k.lod > 2) { k.r(); k.r(); k.box(plush, [0, .68, -.14], [.44, .62, .1], { r: 0 }); k.box(plush, down ? [0, .44, .08] : [0, .6, -.01], down ? [.44, .09, .4] : [.44, .38, .1], { r: 0 }); return; }
  // the back: a shell of pressed steel behind, the padding in front of it, rounded at the shoulders
  k.at([0, .695, -.142], [0, -.13], () => {
    k.extrude(shell, poly(k, [[-.215, -.29, .03], [.215, -.29, .03], [.222, .2, .03], [.17, .33, .09], [-.17, .33, .09], [-.222, .2, .03]]), .035, { r: .011 });
    k.at([0, .01, .048], [0], () => k.cushion(plush, [0, 0, 0], [.41, .056, .57], { corner: .1, edge: 3.2, crown: .022, turn: [0, PI / 2], piping: k.lod ? null : plush, pipe: .007, dents: [[0, .05, .16, .009]] }));
  });
  // the seat on its pivot
  const pan = () => {
    k.box(shell, [0, -.022, .002], [.425, .028, .37], { r: .01, corner: .06 });
    k.cushion(plush, [0, .028, 0], [.42, .065, .39], { corner: .08, edge: 3.4, crown: .02, dents: [[0, -.03, .15, .016]], piping: k.lod ? null : plush, pipe: .007 });
  };
  if (down) k.at([0, .43, .08], [0], pan); else k.at([0, .585, -.012], [0, PI / 2 - .2], pan);
  k.near(1, () => k.tube(shell, [[-.245, .43, -.06], [.245, .43, -.06]], .028));
  // its number, on a little plate
  k.near(1, () => k.box(k.of('brass', 0xa98a4e), [0, down ? .392 : .39, down ? .266 : .0], [.05, .018, .003], { r: .001 }));
};

// ---------------------------------------------------------------- suitcases
// A moulded one standing on its long edge, w wide, h high, t thick: two shells and the seam between, corners, latches, a handle, wheels
const suitcase = (k, f, w, h, t, soft) => {
  const trim = k.of('plastic', 0x2b2b2e, { grime: .7 }), metal = k.of('brushed', 0xa8a8a4, { grime: .6 }), strap = k.of('canvas', 0x33302c, { grime: .6 });
  if (k.lod > 2) { k.box(f, [0, h / 2, 0], [w, h, t], { r: 0 }); return; }
  k.box(f, [0, h / 2, 0], [w, h, t], { r: soft ? .03 : .018, corner: soft ? .065 : .045, up: 'z' });
  if (!soft) {
    k.box(metal, [0, h / 2, 0], [w + .005, h + .005, .012], { r: .001, corner: .047, up: 'z' });
    k.near(1, () => { for (const s of pair) for (const z of pair) k.box(f, [0, h / 2 + s * h * .24, z * (t / 2 + .001)], [w - .075, .014, .006], { r: .0025 }); });
    k.near(1, () => { for (const x of pair) k.box(metal, [x * w * .28, h + .004, 0], [.03, .012, .04], { r: .002 }); });
  } else {
    for (const x of pair) k.box(strap, [x * w * .22, h / 2, 0], [.034, h + .006, t + .008], { r: .004 });
    k.near(1, () => k.box(f, [0, h * .42, t / 2 + .008], [w * .62, h * .46, .022], { r: .01, corner: .03, up: 'z' }));
    k.near(1, () => k.box(metal, [0, h * .665, t / 2 + .021], [w * .56, .006, .004], { r: .0015 }));
  }
  // the handle on top, lying a little to one side
  for (const x of pair) k.box(trim, [x * .07, h + .012, 0], [.026, .028, .034], { r: .005 });
  k.tube(trim, [[-.07, h + .014, 0], [-.06, h + .044, 0, .02], [.06, h + .044, 0, .02], [.07, h + .014, 0]], .022, { section: [.026, .016, .006], up: [0, 0, 1] });
  k.near(1, () => { for (const x of pair) for (const z of pair) k.drum(trim, [x * (w / 2 - .045), -.013, z * (t / 2 - .032)], .03, .016, { r: .004 }); });
};
const CASES = [0x6e3b36, 0x34485e, 0x42524a, 0x8a7658, 0x35353a, 0x7a7c80];

export const GOODS = {
  // a row of the cinema's: every half metre a seat. 0: up, 1: down, 2 and 3: the same at the end of a row
  seat: { size: [-.28, 0, -.24, .28, 1.04, .29], shapes: 4, dress: (r) => [r.pick([0x6c2529, 0x6a2429, 0x632226])], make(k, { shape }) { seat(k, shape & 1, shape > 1); } },
  // to pin a dress on: no head, no arms, one foot
  dressform: {
    size: [.52, 1.57, .52], shapes: 2, dress: (r) => [r.pick([0xbfb094, 0xb3a488, 0x3b3a3e])],
    make(k, { shape }) {
      const linen = k.of('canvas', 0xffffff, { tint: 1, wear: 1.3, grime: .65 }), wood = k.of('varnish', 0x6d4a30, { wear: 1.8, grime: .6 }), brass = k.of('brass', 0xa98a4e, { grime: .5 });
      // [height, across, from front to back, how far the front of it stands out]
      const body = shape ? [[.8, .3, .22, 0], [.89, .35, .26, 0], [1.02, .26, .2, 0], [1.16, .3, .22, .008], [1.26, .33, .23, .016], [1.36, .4, .18, 0], [1.415, .32, .15, 0], [1.45, .14, .115, 0], [1.5, .11, .1, 0]]
        : [[.8, .32, .23, 0], [.9, .365, .27, 0], [1.03, .245, .19, 0], [1.15, .28, .22, .012], [1.235, .31, .235, .034], [1.34, .36, .19, .004], [1.41, .31, .15, 0], [1.45, .13, .11, 0], [1.5, .1, .095, 0]];
      k.loft(linen, body.map(([y, w, d, out]) => ({ y, w, d, corner: Math.min(w, d) * .48, z: out / 2 })).map((q, i) => ({ ...q, d: q.d + body[i][3] })), { smooth: true, r: .012 });
      // the seams: down the front, the back and both sides, round the waist
      const seam = k.of('canvas', shape ? 0x55545a : 0x8a7a60, { grime: .5 });
      k.near(1, () => {
        for (const f of [1, -1]) k.tube(seam, body.slice(0, 8).map(([y, , d, out]) => [0, y, f > 0 ? d / 2 + out + .0006 : -d / 2 - .0006]), .0036);
        for (const f of pair) k.tube(seam, body.slice(0, 7).map(([y, w, , out]) => [f * (w / 2 + .0006), y, out / 2]), .0036);
      });
      // the cap of the neck with its knob, the board under the hips
      k.lathe(wood, [[0, 1.496], [.056, 1.497, .004], [.057, 1.514, .006], [.02, 1.524, .004], [.013, 1.532], [.019, 1.548, .01], [0, 1.558]]);
      k.lathe(wood, [[0, .782], [.11, .784, .004], [.112, .802, .004], [0, .804]]);
      // one turned leg of wood with a brass collar to set the height, and three feet bent out from it
      k.lathe(wood, [[0, .12], [.026, .13, .006], [.034, .2, .02], [.02, .3, .03], [.024, .42, .03], [.018, .46, .004], [.018, .785], [0, .785]]);
      k.lathe(brass, [[.0185, .55], [.027, .553, .003], [.027, .59, .003], [.0185, .593]]);
      k.ring(3, () => {
        k.tube(wood, [[0, .26, .02], [0, .22, .1, .07], [0, .07, .16, .08], [0, .022, .232]], .034, { size: (t) => 1 - .35 * t });
        k.lathe(brass, [[0, 0], [.016, .004, .006], [.015, .022, .008], [0, .028]], { at: [0, 0, .232] });
      });
    },
  },
  // one by itself, wherever it has ended up. 0: a moulded shell, 1: canvas with its straps
  suitcase: {
    size: [.68, .5, .26], shapes: 2, dress: (r, n) => [r.pick(n ? [0x6e5a3c, 0x42524a, 0x34485e, 0x5a4a3a] : CASES)],
    make(k, { shape }) { const f = shape ? k.of('canvas', 0xffffff, { tint: 1, wear: 1.2, grime: .6 }) : k.of('plastic', 0xffffff, { tint: 1, wear: 1.3, grime: .6, gloss: .2 }); k.at([0, .013, 0], [0], () => suitcase(k, f, .64, .428, .2, shape === 1)); },
  },
  // suitcases on a low stand, biggest at the bottom: 0 to 2 are three such stands
  casestack: {
    size: (w, d, h) => [w, h + .08, d], sized: true, shapes: 3, dress: (r) => { const a = r.int(0, CASES.length - 1); return [CASES[a], CASES[(a + 1 + r.int(0, CASES.length - 2)) % CASES.length]]; },
    split(r, { w, d, h }) { return [[0, 0, r.range(-.03, .03), r.int(0, 2), w, d, h]]; },
    make(k, { w, d, h, r }) {
      const wood = k.of('melamine', 0x5a4a3c, { wear: 1.6, grime: .8 }), alu = k.of('brushed', 0xa8a9a6), a = k.of('plastic', 0xffffff, { tint: 1, wear: 1.3, grime: .6, gloss: .2 }), b = k.of('canvas', 0xffffff, { tint: 2, wear: 1.2, grime: .6 });
      // the stand: a top on a set-back block
      const top = .3, D = Math.min(.62, d - .12), W = w - .1;
      k.box(k.of('rubber', 0x2b2b2c), [0, .03, 0], [W - .12, .06, D - .1], { r: .003 });
      k.box(wood, [0, .058 + (top - .11) / 2, 0], [W - .05, top - .11, D - .05], { r: .008 });
      k.box(alu, [0, top - .062, 0], [W - .045, .022, D - .045], { r: .003 });
      k.box(wood, [0, top - .026, 0], [W, .052, D], { r: .012, corner: .02 });
      // a big one standing, a smaller one leaning on it; at the other end two lying, one on the other
      const big = Math.min(.68, W * .34), hb = Math.min(h - top + .08, .5), x = -W / 2 + big / 2 + .08 + r.range(0, .06), t = r.range(.2, .24);
      k.at([x, top + .0128, -.08], [r.range(-.14, .14)], () => suitcase(k, a, big, hb, t, false));
      k.at([x + r.range(-.03, .05), top + .0128, .17], [r.range(-.2, .2)], () => suitcase(k, b, big * .68, hb * .66, .15, true));
      if (W > 1.2) {
        const w2 = Math.min(.62, W * .36), x2 = W / 2 - w2 / 2 - .07;
        k.at([x2, top, .02], [r.range(-.12, .12)], () => {
          k.at([0, .11, -.2], [0, PI / 2], () => k.at([0, -.001, 0], [0], () => suitcase(k, b, w2, .4, .22, true)));
          k.at([.01, .3, -.16], [.14], () => k.at([0, 0, 0], [0, PI / 2], () => suitcase(k, a, w2 * .82, .32, .15, false)));
        });
      }
      k.near(1, () => k.at([.04, top + .001, D / 2 - .08], [-.3], () => { k.box(k.of('card', 0xd9d4c0), [0, .034, 0], [.11, .068, .003], { r: .001, turn: [0, -.3] }); k.print([0, .036, .0035], [.09, .05], PRINTS.plate, { turn: [0, -.3] }); }));
    },
  },
  // a moulded basket with slots and two handles of wire. 0 to 2: its colour
  shopbasket: {
    size: [.46, .36, .58], dress: (r) => [r.pick([0x9a3a30, 0x30548a, 0x356a4c])],
    make(k, { r }) { basket(k, 1, [-.12, .12].map((v) => v + r.range(-.4, .4))); },
  },
  shopbaskets: {
    size: [.46, .84, .4], shapes: 2, dress: (r) => [r.pick([0x9a3a30, 0x30548a, 0x356a4c])],
    make(k, { shape, r }) {
      const n = 5 + shape * 2, dy = .058;
      // the stand they are stacked in: a frame of tube on the floor
      const chrome = k.of('chrome', 0xb4b6b8, { grime: .7 });
      k.tube(chrome, [[-.2, .01, -.15], [.2, .01, -.15], [.2, .01, .15], [-.2, .01, .15]], .02, { closed: true, bend: .04 });
      for (const x of pair) for (const z of pair) k.tube(chrome, [[x * .2, .012, z * .12], [x * .2, .092, z * .12]], .016);
      for (let i = 0; i < n; i++) k.at([r.range(-.008, .008), .075 + i * dy, r.range(-.008, .008)], [r.range(-.05, .05)], () => basket(k, i === n - 1 ? 2 : 0));
    },
  },
  // somebody's bottle, left on a table: 0 green glass, 1 brown, 2 the white one of a cyclist, 3 a soft drink (the `bottle` of the floors is the old one:
  // the climbing gym draws those, and it has no crafted props)
  softbottle: {
    size: [.076, .25, .076], shapes: 4, dress: (r, n) => [[0x2e4a34, 0x4a2e1c, 0xd8d6cc, 0x3a2420][n || 0]],
    make(k, { shape }) {
      const body = k.of(shape === 2 ? 'plastic' : 'gloss', 0xffffff, { tint: 1, wear: .7, grime: .6 }), cap = k.of(shape < 2 ? 'zinc' : 'plastic', shape === 2 ? 0x2f4d7a : shape === 3 ? 0x9a2f28 : 0x9a9c94), label = k.of('paper', shape === 3 ? 0xa83a30 : 0xd6d0ba, { grime: .6 });
      if (shape === 2) {
        k.lathe(body, [[0, .003], [.03, 0, .005], [.0365, .012, .008], [.0365, .075, .014], [.0325, .095, .014], [.0365, .12, .014], [.0365, .175, .02], [.02, .2, .008], [.019, .208], [0, .208]]);
        k.lathe(cap, [[.022, .202], [.023, .218, .003], [.012, .225, .003], [.007, .238, .003], [0, .24]]);
        k.near(1, () => k.lathe(label, [[.0372, .13], [.0372, .165]]));
      } else {
        const soft = shape === 3;
        k.lathe(body, [[0, .008], [.022, .002], [.032, 0, .006], [.0362, .012, .008], [.0362, soft ? .13 : .12, soft ? .03 : .022], [.016, soft ? .19 : .175, .025], [.0125, .215, .004], [.0145, .22, .002], [.0125, .225], [0, .225]]);
        k.lathe(cap, [[.0148, .2215], [.0148, .2385, .002], [0, .24]]);
        k.lathe(label, [[.0369, .034], [.0369, .1]]);
        k.near(0, () => k.lathe(k.of('paper', 0x3a4a60), [[.0373, .056], [.0373, .076]]));
      }
    },
  },
};

// how 0: one of a stack (only what shows), 1: loose, with its handles lying over, 2: the top one of a stack
function basket(k, how, tilt = [0, 0]) {
  const p = k.of('plastic', 0xffffff, { tint: 1, wear: 1.4, grime: .7 }), wire = k.of('chrome', 0xaeb0b0), grip = k.of('plastic', 0x2e2f32);
  if (k.lod > 2) { if (how !== 0) k.box(p, [0, .1, 0], [.34, .2, .23], { r: 0 }); else k.box(p, [0, .2, 0], [.38, .022, .27], { r: 0 }); return; }
  const at = (t) => [.29 + .09 * t, .19 + .08 * t], H = .2;
  // the floor of it, the rim, four corners
  if (how) k.box(p, [0, .008, 0], [at(0)[0], .016, at(0)[1]], { r: .005, corner: .03 });
  const [W, D] = at(1);
  k.tube(p, [[-W / 2, H, -D / 2], [W / 2, H, -D / 2], [W / 2, H, D / 2], [-W / 2, H, D / 2]], .022, { closed: true, bend: .035 });
  for (const x of pair) for (const z of pair) k.tube(p, [[x * (at(0)[0] / 2 - .01), .012, z * (at(0)[1] / 2 - .01)], [x * (W / 2 - .012), H, z * (D / 2 - .012)]], .022, { section: [.022, .022, .006] });
  // the wall: solid for the upper third, and under it slots between upright ribs
  const ribs = how === 0 ? 3 : 7, [bw, bd] = at(.8);
  for (const s of pair) { k.at([0, H - .04, s * (bd / 2 - .0045)], [0, s * .2], () => k.box(p, [0, 0, 0], [bw - .02, .072, .0055], { r: .002, up: 'z', corner: .006 })); k.at([s * (bw / 2 - .0045), H - .04, 0], [0, 0, -s * .22], () => k.box(p, [0, 0, 0], [.0055, .072, bd - .024], { r: .002, up: 'x', corner: .006 })); }
  if (k.lod < 2) {
    for (const s of pair) {
      for (let i = 1; i < ribs; i++) { const u = i / ribs - .5; k.tube(p, [[u * (at(0)[0] - .02), .012, s * (at(0)[1] / 2 - .004)], [u * (W - .02), H - .004, s * (D / 2 - .004)]], .009, { section: [.011, .006, .002], up: [0, 0, 1] }); }
      for (let i = 1; i < ribs - 1; i++) { const u = i / (ribs - 1) - .5; k.tube(p, [[s * (at(0)[0] / 2 - .004), .012, u * (at(0)[1] - .02)], [s * (W / 2 - .004), H - .004, u * (D - .02)]], .009, { section: [.011, .006, .002], up: [1, 0, 0] }); }
    }
  } else if (k.lod < 3 && how) for (const s of pair) { k.box(p, [0, H / 2, s * (at(.5)[1] / 2 - .004)], [at(.5)[0], H - .02, .006], { r: 0 }); k.box(p, [s * (at(.5)[0] / 2 - .004), H / 2, 0], [.006, H - .02, at(.5)[1]], { r: 0 }); }
  if (!how) return;
  // the handles: two bails of wire on the long sides, a grip on each. Those of the top one stand over it and lean together
  [-1, 1].forEach((s, i) => {
    const a = how === 2 ? -s * 1.25 : s * (1.2 + tilt[i] * .3), len = .14, z0 = s * (D / 2 - .012), top = [H + Math.cos(a) * len, z0 + Math.sin(a) * len];
    k.tube(wire, [[-.11, H, z0], [-.11, top[0], top[1], .03], [.11, top[0], top[1], .03], [.11, H, z0]], .009);
    k.tube(grip, [[-.055, top[0], top[1]], [.055, top[0], top[1]]], .022);
  });
}
