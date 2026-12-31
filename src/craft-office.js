// Crafted props (docs/models.md): the offices'.
import { PRINTS } from './finishes.js';
import { rect, poly, circle } from './kit.js';

const PI = Math.PI, pair = [-1, 1];
const BLACK = 0x35363a, GREY = 0x8b8c88, PUTTY = 0xc9c1a8, PAPER = 0xe9e5d8;

export const OFFICE = {
  // A task chair on five castors: 0 with loop arms, 1 without any, 2 a tall back and pads on posts. It faces +z
  chair: {
    size: [.72, 1.06, .72], shapes: 3,
    dress: (r) => [r.pick([0x506470, 0x6a3f44, 0x4d5056, 0x6a6656, 0x44605c, 0x77716a, 0x4d5270, 0x3f4246])],
    make(k, { shape, r }) {
      const cloth = k.of('weave', 0xffffff, { tint: 1, grime: .6 }), nylon = k.of('plastic', BLACK, { wear: .9, grime: .6 }), black = k.of('powder', 0x303133, { wear: 1.4 }), chrome = k.of('chrome', 0xb8babb), pu = k.of('rubber', 0x37383a, { gloss: .5, wear: .7 }), tyre = k.of('rubber', 0x2f3033, { grime: .8 });
      // the star: five arms that thin out and drop towards their castors
      k.ring(5, () => {
        k.tube(nylon, [[0, .103, .02], [0, .098, .12], [0, .078, .295]], .05, { section: [.052, .046, .013], up: [0, 1, 0], size: (t) => [1 - .42 * t, 1 - .45 * t] });
        k.drum(nylon, [0, .066, .29], .034, .026, { r: .006 });
        k.castor({ tyre, hub: nylon, fork: nylon, stem: chrome }, [0, .07, .29], .05, { yaw: r.range(-PI, PI) });
      }, .3);
      k.lathe(nylon, [[.03, .062], [.047, .066, .006], [.05, .118, .01], [.036, .136, .008], [.034, .14]]);
      // the gas spring in its sleeves
      k.lathe(nylon, [[.033, .138], [.031, .235, .004], [.027, .239], [.026, .315, .004], [.021, .318]]); k.lathe(chrome, [[.0145, .3], [.0145, .402]]);
      // what the seat is bolted to, its lever and the knob for how hard it leans
      k.loft(black, [{ y: .384, w: .11, d: .15, corner: .02, z: -.01 }, { y: .4, w: .15, d: .23, corner: .02 }, { y: .428, w: .16, d: .25, corner: .02 }], { r: .003 });
      k.tube(chrome, [[.05, .404, .05], [.19, .4, .06, .02], [.235, .388, .065]], .008); k.tube(pu, [[.2, .397, .061], [.245, .385, .066]], .015, { round: true });
      k.lathe(nylon, [[0, 0], [.02, 0, .004], [.023, .03, .005], [0, .032]], { at: [0, .384, .075], turn: [0, PI / 2] });
      // the seat: a moulded pan, and foam that has been sat on, its front edge falling away under the knees
      const tall = shape === 2;
      k.bend(([x, y, z]) => [x, y - 1.9 * Math.max(0, z - .1) ** 2 + .25 * x * x, z], .9, () => {
        k.loft(nylon, [{ y: .428, w: .3, d: .28, corner: .06 }, { y: .438, w: .43, d: .42, corner: .1 }, { y: .458, w: .474, d: .462, corner: .1 }], { r: .004 });
        k.cushion(cloth, [0, .488, 0], [.49, .072, .478], { corner: .1, edge: 3.4, crown: .02, dents: [[-.085, -.05, .1, .012], [.085, -.05, .1, .012]], piping: cloth, pipe: .007 });
      });
      // the bar up its back: flat steel, bent once
      k.tube(black, [[0, .412, -.06], [0, .412, -.262, .055], [0, .6, -.292], [0, tall ? .78 : .74, -.29]], .05, { section: [.056, .007, .002] });
      k.lathe(nylon, [[0, 0], [.02, 0, .003], [.024, .022, .004], [0, .024]], { at: [0, .57, -.298], turn: [0, -PI / 2 - .1] });
      k.at([0, tall ? .79 : .73, tall ? -.262 : -.254], [0, PI / 2 - .13], () => k.bend(([x, y, z]) => [x, y + .62 * x * x + .014 * Math.cos((z - .07) * 9) - .014, z], .7, () => {
        const h = tall ? .52 : shape ? .3 : .38, w = tall ? .45 : shape ? .4 : .42;
        k.box(nylon, [0, -.027, 0], [w - .02, .014, h - .02], { r: .006, corner: .085 });
        k.cushion(cloth, [0, .002, 0], [w, .05, h], { corner: .1, edge: 3.2, crown: .012, dents: [[0, .05, .16, .008]], piping: cloth, pipe: .007 });
      }));
      if (shape === 0) k.mirror(() => {   // a closed loop of moulded polyurethane, its top worn smooth by elbows
        k.tube(pu, [[.17, .43, -.03], [.27, .428, -.03, .035], [.285, .655, -.1, .045], [.285, .672, .135, .05], [.27, .428, .045, .035], [.17, .43, .045]], .03, { section: [.036, .026, .011] });
        k.loft(pu, [{ y: .664, w: .036, d: .22, corner: .017, x: .285, z: .015 }, { y: .674, w: .056, d: .25, corner: .027, x: .285, z: .015 }, { y: .686, w: .052, d: .245, corner: .025, x: .285, z: .015 }], { r: .006 });
      });
      if (tall) k.mirror(() => {
        k.tube(black, [[.12, .418, -.01], [.292, .418, -.01, .03], [.292, .64, -.01]], .04, { section: [.045, .012, .003] }); k.box(nylon, [.292, .56, -.01], [.026, .15, .058], { r: .006 });
        k.loft(pu, [{ y: .634, w: .05, d: .19, corner: .025, x: .29, z: .01 }, { y: .648, w: .084, d: .255, corner: .04, x: .29, z: .01 }, { y: .665, w: .08, d: .25, corner: .038, x: .29, z: .01 }], { r: .008 });
      });
    },
  },

  // Whoever sat here had a drawer pedestal on their right and a screen. 0: steel, putty and brown laminate; 1: veneer on a wooden carcass; 2: a grey one with a pedestal at each side
  desk: {
    size: (w, d, h) => [w, h, d], sized: true, shapes: 3,
    dress: (r, n) => [n === 1 ? r.pick([0x94704e, 0x7e5d42, 0xa5825c]) : n ? 0xa9aba6 : r.pick([0x8c7052, 0xa08a66, 0x776048])],
    with(r, { w, h }, shape) {
      const out = [], side = -1, x = side * w * .16;
      if (r() < .82) { out.push(['monitor', x, h, -.16, side * -.16 + r.range(-.14, .14)]); if (r() < .9) out.push(['keyboard', x + r.range(-.03, .03), h, .24, r.range(-.12, .12)]); }
      if (r() < .8) out.push(['papers', side * -w * .27 + r.range(-.05, .05), h, r.range(-.1, .12), r.range(-.3, .3)]);
      return out;
    },
    make(k, { shape, w, d, h, r }) {
      const steel = shape < 2 ? k.of('powder', PUTTY, { wear: 1.3 }) : k.of('powder', 0x9b9e9b, { wear: 1.3 }), dark = k.of('powder', 0x3a3b3c), top = shape === 1 ? k.of('varnish', 0xffffff, { tint: 1, wear: 1.3 }) : k.of('laminate', 0xffffff, { tint: 1 }), lip = shape === 1 ? k.of('varnish', 0xe2d6cc, { tint: 1, wear: 1.6 }) : k.of('rubber', 0x2c2723, { gloss: .3 });
      const wood = k.of('veneer', 0xf0e4da, { tint: 1 }), chrome = k.of('chrome', 0xb4b6b7), W = w - .06, D = d - .08, T = .03, pw = .42, ph = h - T - .012;
      k.box(top, [0, h - T / 2, 0], [W, T, D], { r: shape === 1 ? .004 : .002, corner: shape === 1 ? .006 : .02, side: lip });
      // the pedestal: a carcass, and drawers a hair's breadth apart, the lowest one deep enough for files
      const pedestal = (x) => k.at([x, 0, 0], [0], () => {
        const y0 = .09, body = shape === 1 ? wood : steel, H = ph - y0, n = shape === 2 ? 2 : 3, hs = n === 3 ? [.42, .29, .29] : [.6, .4];
        k.box(body, [0, y0 + H / 2, -.012], [pw, H, D - .1], { r: .003 });
        if (shape === 1) k.box(k.of('dark', 0x15110e), [0, .05, -.02], [pw - .05, .1, D - .16]); else k.mirror(() => { for (const z of [-D / 2 + .1, D / 2 - .13]) { k.drum(dark, [pw / 2 - .035, .012, z], .03, .08); k.drum(k.of('rubber', BLACK), [pw / 2 - .035, 0, z], .036, .014, { r: .003 }); } });
        let y = y0 + .004;
        hs.forEach((q, i) => {
          const fh = q * (H - .012) - .004, z = D / 2 - .05, out = r() < .12 ? r.range(.02, .09) : 0; y += fh / 2;
          k.box(body, [0, y, z + out], [pw - .012, fh, .02], { r: .0025, up: 'z', corner: .003 }); if (out) k.box(k.of('dark', 0x1c1a18), [0, y - .01, z + out / 2], [pw - .04, fh - .04, out]);
          if (shape === 1) { k.handle(k.of('brass', 0xa98a4e), [0, y + fh * .1, z + out + .01], .1, .024, .009); for (const s of pair) k.drum(k.of('brass', 0xa98a4e), [s * .05, y + fh * .1, z + out + .01], .02, .003, { turn: [0, PI / 2] }); }
          else { k.box(k.of('dark', 0x111111), [0, y + fh / 2 - .026, z + out + .0095], [.13, .026, .004]); k.box(chrome, [0, y + fh / 2 - .015, z + out + .014], [.14, .009, .014], { r: .003 }); }
          if (!i && shape !== 1) { k.box(chrome, [-.1, y + fh * .16, z + out + .0105], [.07, .035, .002], { up: 'z' }); k.print([-.1, y + fh * .16, z + out + .0115], [.06, .026], PRINTS.handwriting); }
          y += fh / 2 + .004;
        });
        k.lock(chrome, [pw / 2 - .035, y - .025, D / 2 - .039]);
      });
      pedestal(W / 2 - pw / 2 - .02); if (shape === 2) pedestal(-W / 2 + pw / 2 + .02);
      // the other end stands on a panel, or on a leg of square tube with a foot; and a board to hide the knees
      const x0 = -W / 2 + .05, xa = shape === 2 ? -W / 2 + pw : x0, xb = W / 2 - pw - .02;
      if (shape === 1) k.box(wood, [x0 - .01, ph / 2 + .006, 0], [.026, ph, D - .1], { r: .002, grain: 'y' });
      else if (!shape) { for (const z of pair) k.tube(steel, [[x0, .02, z * (D / 2 - .12)], [x0, ph, z * (D / 2 - .12)]], .04, { section: [.04, .04, .005] }); k.tube(steel, [[x0, .03, -D / 2 + .03], [x0, .03, D / 2 - .05]], .04, { section: [.045, .03, .006] }); for (const z of pair) k.drum(k.of('rubber', BLACK), [x0, 0, z * (D / 2 - .1)], .034, .018); }
      k.box(shape === 1 ? wood : steel, [(xa + xb) / 2, ph - .21, -D / 2 + .1], [xb - xa, .4, .016], { r: .002 });
      k.box(shape === 1 ? wood : dark, [(xa + xb) / 2, ph - .02, D / 2 - .09], [xb - xa, .04, .02], { r: .002 });
      // a round hole for the leads, with a plastic lid
      k.lathe(k.of('plastic', 0x34302c), [[.0, .001], [.03, .001, .001], [.034, .003, .001], [.038, .0]], { at: [-W * .16, h, -D / 2 + .07] });
    },
  },

  // Fourteen inches of glass in putty-coloured plastic, gone yellow. Off
  monitor: {
    size: [.4, .43, .5], dress: (r) => [r.pick([0xcfc6aa, 0xc8c2b0, 0xd6cba6])],
    make(k) {
      const p = k.of('plastic', 0xffffff, { tint: 1, wear: .5, grime: .6 }), dim = k.of('plastic', 0xb9b3a8, { tint: 1, grime: .7 }), black = k.of('plastic', 0x313233), W = .358, H = .312, cy = .245, z = .165;
      // foot, ball and neck
      k.lathe(p, [[0, 0], [.1, 0, .003], [.104, .008, .004], [.06, .022, .02], [.055, .05]]); k.lathe(dim, [[.075, .043, .004], [.085, .055, .006], [.09, .075]]);
      k.at([0, cy, z], [0, -.05], () => {
        const sw = .276, sh = .212, sy = .012, screen = rect(k, sw, sh, .02, 0, sy);
        k.at([0, 0, -.018], [0], () => k.extrude(p, rect(k, W, H, .016), .036, { r: .007, holes: [screen], open: 'back' }));
        // the slope down to the glass, and the glass: it stands out in the middle
        k.at([0, sy, -.004], [0, -PI / 2], () => k.loft(k.of('plastic', 0x4a4844, { gloss: -.2 }), [{ y: 0, w: sw + .004, d: sh + .004, corner: .022 }, { y: .014, w: sw - .016, d: sh - .016, corner: .02 }], { open: 'both' }));
        const g = k.of('mirrorglass', 0x1f2b28, { grime: .8 }), n = [12, 6, 3, 2][k.lod]; k.grid(g, n, n, (i, j) => { const u = i / n * 2 - 1, v = j / n * 2 - 1; return [u * (sw / 2 - .006), sy + v * (sh / 2 - .006), -.006 - .011 * (u * u + v * v) * .8]; });
        // the back of it: a shell that narrows round the tube, with slots for the heat
        k.at([0, 0, -.035], [0, -PI / 2], () => k.loft(p, [{ y: 0, w: W - .006, d: H - .006, corner: .014 }, { y: .05, w: W - .012, d: H - .012, corner: .02 }, { y: .1, w: W - .05, d: H - .05, corner: .03, z: -.004 }, { y: .25, w: W - .13, d: H - .11, corner: .03, z: -.012 }, { y: .33, w: W - .15, d: H - .13, corner: .03, z: -.014 }], { r: .01, open: 'bottom' }));
        k.vent(p, [0, H / 2 - .0475, -.21], [.19, .08], 9, { turn: [0, -PI / 2 - .25] });
        k.box(k.of('dark', 0x101010), [0, 0, -.034], [W - .004, H - .004, .002], { corner: .014, up: 'z' });
        // buttons, a lamp that is out, a plate where the name was
        for (let i = 0; i < 4; i++) k.box(dim, [.06 + i * .022, -H / 2 + .021, .001], [.014, .008, .006], { r: .0015 });
        k.drum(dim, [W / 2 - .024, -H / 2 + .021, -.002], .017, .007, { turn: [0, PI / 2], r: .002 }); k.box(k.of('gloss', 0x2c4a2c), [W / 2 - .044, -H / 2 + .021, .0004], [.006, .003, .002], { r: .0005 });
        k.box(k.of('brushed', 0x9c9a92), [-W / 2 + .045, -H / 2 + .021, .0004], [.036, .009, .0016], { r: .0004 });
      });
      k.cable(black, [[.03, .2, -.16], [.05, .14, -.235], [.06, .02, -.225], [.09, .006, -.2]], .008);
    },
  },
  // A hundred and one keys with nothing on them any more, and a mouse on its mat
  keyboard: {
    size: [-.25, 0, -.17, .44, .05, .12], dress: (r) => [r.pick([0xcfc6aa, 0xc8c2b0, 0xd6cba6]), r.pick([0x3c4a62, 0x3a3d40, 0x5a3a3a])],
    make(k, { r }) {
      const p = k.of('plastic', 0xffffff, { tint: 1, wear: .5, grime: .8 }), pale = k.of('plastic', 0xfff8ea, { tint: 1, gloss: .3, wear: .4, grime: .8 }), grey = k.of('plastic', 0x8d8a84, { gloss: .3, grime: .8 });
      const slope = .105;
      k.at([0, 0, 0], [0, slope], () => {
        k.loft(p, [{ y: .006, w: .462, d: .162, corner: .008 }, { y: .02, w: .464, d: .164, corner: .009 }, { y: .026, w: .45, d: .15, corner: .008 }], { r: .003 });
        const U = .0189, row = (z, x0, list, h = 0) => { let x = x0; for (const [n, g, c] of list) for (let i = 0; i < Math.abs(g || 1); i++) { if (!c) { x += n * U; continue; } const w = n * U; k.loft(c === 2 ? grey : pale, [{ y: .025, w: w - .0012, d: U - .0014, corner: .001, x: x + w / 2, z }, { y: .0345 + h, w: w - .0066, d: U - .0066, corner: .0015, x: x + w / 2, z: z - .0008 }], { open: 'bottom', r: k.lod ? 0 : .0008 }); x += w; } };
        if (!k.lod) {
          const x = -.219; row(-.058, x, [[1, 1, 2], [1, 1, 0], [1, 4, 1], [.5, 1, 0], [1, 4, 2], [.5, 1, 0], [1, 4, 1], [.35, 1, 0], [1, 3, 2]]);
          row(-.031, x, [[1, 13, 1], [2, 1, 2], [.35, 1, 0], [1, 3, 2], [.35, 1, 0], [1, 4, 2]], .002); row(-.012, x, [[1.5, 1, 2], [1, 12, 1], [1.5, 1, 1], [.35, 1, 0], [1, 3, 2], [.35, 1, 0], [1, 4, 1]], .001);
          row(.007, x, [[1.75, 1, 2], [1, 11, 1], [2.25, 1, 2], [3.7, 1, 0], [1, 4, 1]]); row(.026, x, [[2.25, 1, 2], [1, 10, 1], [2.75, 1, 2], [1.35, 1, 0], [1, 1, 2], [1.35, 1, 0], [1, 4, 1]]); row(.045, x, [[1.5, 1, 2], [1, 1, 0], [1.5, 1, 2], [7, 1, 1], [1.5, 1, 2], [1, 1, 0], [1.5, 1, 2], [.35, 1, 0], [1, 3, 2], [.35, 1, 0], [2, 1, 1], [1, 2, 1]], .001);
        } else { const keys = (x, z, w, d) => k.box(pale, [x, .029, z], [w, .009, d], { r: .003 }); for (const z of k.lod > 1 ? [.007] : [-.031, -.012, .007, .026, .045]) { const d = k.lod > 1 ? .095 : .016; keys(-.077, z, .28, d); keys(.1, z, .055, d); keys(.18, z, .07, d); } keys(-.02, -.058, .39, .015); }
        k.near(0, () => { for (let i = 0; i < 3; i++) k.box(k.of('gloss', 0x35503a), [.165 + i * .014, .0262, -.058], [.006, .001, .003], { r: 0 }); });
      });
      k.mirror(() => k.box(k.of('rubber', BLACK), [.19, .007, -.07], [.03, .014, .008], { r: .002 }));
      // the mouse, a little askew
      const mx = .32, mz = .02 + r.range(-.02, .02), a = r.range(-.4, .3);
      k.box(k.of('foam', 0xffffff, { tint: 2, grime: .8 }), [mx, .0025, .01], [.22, .005, .185], { r: .001, corner: .012 });
      k.at([mx, .005, mz], [a], () => {
        k.loft(p, [{ y: .002, w: .054, d: .1, corner: .02 }, { y: .012, w: .06, d: .108, corner: .024 }, { y: .024, w: .055, d: .098, corner: .025, z: .002 }, { y: .031, w: .038, d: .068, corner: .019, z: .008 }, { y: .0335, w: .012, d: .03, corner: .006, z: .01 }], { smooth: true });
        k.near(1, () => { k.box(k.of('dark', 0x2a2824), [0, .0272, -.034], [.0012, .003, .032], { turn: [0, .28], r: 0 }); k.box(k.of('dark', 0x2a2824), [0, .0305, -.0155], [.05, .0012, .001], { r: 0 }); });
        k.cable(p, [[0, .012, -.05], [.004, .006, -.09], [-.03, .003, -.13], [-.09, .003, -.15]], .004);
      });
      k.cable(p, [[-.1, .018, -.08], [-.1, .012, -.11], [-.06, .004, -.135], [0, .004, -.145]], .005);
    },
  },
  papers: {
    size: [.36, .12, .42], shapes: 3,
    make(k, { shape, r }) {
      const sheet = (n, y, c) => { for (let i = 0; i < n; i++) k.box(k.of('paper', c, { grime: .2, wear: 0 }), [r.range(-.004, .004), y + i * .0045, r.range(-.004, .004)], [.21, .0044, .297], { r: 0, turn: [r.range(-.03, .03)] }); return y + n * .0045; };
      let y = .0022;
      if (shape === 1) {   // two trays, one over the other, of brown see-through plastic
        const t = k.of('plastic', 0x4a3a2c, { gloss: .5 });
        for (const h of [0, .065]) { k.box(t, [0, h + .003, 0], [.26, .003, .34], { corner: .012 }); k.mirror(() => k.box(t, [.129, h + .02, -.02], [.003, .036, .3])); k.box(t, [0, h + .02, -.169], [.25, .036, .003]); if (!h) k.mirror(() => { for (const z of pair) k.tube(k.of('chrome', 0xaaaaaa), [[.12, .02, z * .13], [.12, .066, z * .13]], .005); }); }
        sheet(3, .007, PAPER); sheet(r.int(1, 2), .072, 0xe2dcc6); return;
      }
      y = sheet(shape ? 7 : 3, y, PAPER); if (shape) { k.box(k.of('card', 0xc2a26c), [.012, y + .001, .004], [.235, .004, .31], { turn: [.09], corner: .004 }); y += .005; }
      k.at([.01, y, 0], [r.range(-.3, .1)], () => { k.box(k.of('paper', PAPER, { grime: .2, wear: 0 }), [0, 0, 0], [.21, .0015, .297], { r: 0 }); k.print([0, .001, 0], [.2, .285], shape ? PRINTS.table : PRINTS.letter, { turn: [0, -PI / 2] }); });
      if (!shape) k.at([.05, y + .006, .02], [.9], () => { k.tube(k.of('gloss', 0x1d2c56), [[0, 0, -.06], [0, 0, .055]], .008); k.tube(k.of('gloss', 0x111215), [[0, 0, .055], [0, 0, .074]], .008, { size: (t) => 1 - .8 * t }); k.tube(k.of('gloss', 0x1d2c56), [[0, .006, -.055], [0, .006, -.02]], .002); });
    },
  },

  // Steel drawers for files, one cabinet of them, half a metre wide and as high as is asked for; a row of them where there is room for one, back to back if it is a metre deep.
  // Over the height of four drawers there is a cupboard on top. 0 and 1: a bent lip to pull at (1: one drawer not quite shut, and something stuck to its side), 2: bow handles
  files: {
    size: (w, d, h, shape) => [-.25, 0, -.245, .25, h, shape === 1 ? .34 : .275], sized: true, shapes: 3, dress: (r) => [r.pick([0x8c8b80, 0x68756c, 0xa9a594, 0x85796a, 0x6d7478])],
    split(r, { w, d, h }, shape) {
      const out = [], n = Math.max(1, Math.round(w / .5)), deep = d > .8 ? [[1, d / 2 - .26], [-1, .26 - d / 2]] : [[1, 0]];
      for (const [s, z] of deep) for (let i = 0; i < n; i++) out.push([(i - (n - 1) / 2) * w / n, z, s > 0 ? 0 : PI, shape === 2 ? 2 : r() < .2 ? 1 : 0, .5, .5, h]);
      return out;
    },
    make(k, { shape, h: tall, r }) {
      const h = tall > 1.7 ? 1.33 : tall, paint = k.of('powder', 0xffffff, { tint: 1, wear: 1.5, grime: .6 }), dark = k.of('dark', 0x1c1c1c), chrome = k.of('chrome', 0xaeb0b0), W = .488, D = .47, m = Math.max(2, Math.round((h - .06) / .325)), ajar = shape === 1 ? r.int(0, m - 1) : -1;
      // a carcass of folded sheet: its sides stand a little proud of the drawers, over a plinth that is set back
      k.box(dark, [0, .03, -.01], [W - .02, .06, D - .05]); k.box(paint, [0, h / 2 + .024, -.012], [W, h - .05, D - .024], { r: .003 });
      k.near(2, () => { k.mirror(() => k.box(paint, [W / 2 - .0072, h / 2 + .023, D / 2 - .0115], [.016, h - .052, .024], { r: .0025 })); k.box(paint, [0, h - .0135, D / 2 - .0108], [W + .003, .024, .024], { r: .003 }); k.box(paint, [0, .06, D / 2 - .014], [W - .02, .02, .02], { r: .002 }); });
      const H = (h - .024 - .072) / m;
      for (let i = 0; i < m; i++) {
        const y = .072 + H * (i + .5), left = i === ajar ? r.range(.03, .07) : r() < .3 ? .004 : 0, a = left > .01 ? 0 : r.range(-.003, .003), card = r(), what = r.int(0, 2), tone = r() < .5 ? PAPER : 0xd9cfa6;
        k.at([0, y, D / 2 - .011 + left], [0, 0, a], () => {
          if (left > .01) k.box(dark, [0, -.01, -left / 2 - .008], [W - .06, H - .05, left]);
          k.box(paint, [0, 0, 0], [W - .037, H - .006, .02], { r: .004, up: 'z', corner: .005 });
          // a pressed frame, the pull, the holder with its card
          k.near(0, () => { for (const s of pair) k.box(paint, [0, s * (H / 2 - .03), .0095], [W - .1, .004, .005], { r: .002 }); });
          if (shape === 2) k.handle(chrome, [0, H * .06, .008], .11, .03, .01); else { k.box(dark, [0, H * .05, .0103], [.1, .034, .001], { r: 0 }); k.near(1, () => k.at([0, 0, 0], [-PI / 2], () => k.sheet(chrome, [[.008, H * .05 + .022], [.03, H * .05 + .02, .008], [.032, H * .05 - .004, .003], [.024, H * .05 - .009]], .1, .0022, { r: .006 }))); }
          k.at([0, H * .27, .0105], [0], () => { k.near(1, () => k.extrude(chrome, rect(k, .082, .046, .003), .003, { r: .0008, holes: [rect(k, .066, .03, .002)] })); if (card < .75) k.print([0, 0, .0004], [.068, .032], [PRINTS.handwriting, PRINTS.letter, PRINTS.stamp][what], { paper: tone }); else k.box(dark, [0, 0, .0003], [.066, .03, .0008], { r: 0 }); });
          if (shape !== 2) k.drum(chrome, [W / 2 - .05, H * .05, .009], .014, .005, { turn: [0, PI / 2] });
        });
      }
      k.lock(chrome, [W / 2 - .05, h - .045, D / 2 + .001], .017);
      if (tall > h) k.at([0, h + .003, 0], [0], () => {   // the cupboard: the same sheet, two doors that do not quite meet
        const T = tall - h - .003, dw = (W - .034) / 2;
        k.box(dark, [0, .0, -.01], [W - .02, .008, D - .04]); k.box(paint, [0, .004 + (T - .004) / 2, -.012], [W, T - .004, D - .024], { r: .003 });
        k.near(2, () => { k.mirror(() => k.box(paint, [W / 2 - .0072, .005 + (T - .006) / 2, D / 2 - .0115], [.016, T - .007, .024], { r: .0025 })); for (const y of [.0165, T - .0135]) k.box(paint, [0, y, D / 2 - .0108], [W + .003, .024, .024], { r: .003 }); });
        k.mirror((s) => k.box(paint, [dw / 2 + .0012, T / 2, D / 2 - .011 + (s > 0 ? .0015 : 0)], [dw - .003, T - .056, .018], { r: .003, up: 'z', corner: .003 }));
        k.near(1, () => { k.lathe(chrome, [[.02, 0], [.021, .004, .002], [.017, .0045], [.014, .001], [0, .001]], { at: [.05, T / 2, D / 2 - .001], turn: [0, PI / 2] }); k.box(chrome, [.05, T / 2, D / 2 + .004], [.006, .024, .008], { r: .002 }); });
        k.lock(chrome, [.05, T / 2 - .045, D / 2 - .001], .013);
        if (shape === 1) k.at([.1, T * .62, D / 2 - .0002], [0, 0, .06], () => k.print([0, 0, 0], [.11, .07], PRINTS.sticker, { paper: 0xc9b98a }));
      });
      // the back: a sheet let into a frame, and its welds
      k.near(1, () => k.box(paint, [0, h / 2 + .01, -D / 2 - .001], [W - .05, h - .13, .003])); k.near(0, () => { for (const s of pair) for (let y = .15; y < h - .1; y += .22) k.drum(paint, [s * (W / 2 - .012), y, -D / 2], .009, .0015, { turn: [0, -PI / 2] }); });
      if (shape === 1) k.at([W / 2, h * .7, .04], [PI / 2, 0, .05], () => { k.box(k.of('paper', PAPER, { wear: 0 }), [0, 0, .0006], [.15, .21, .0006], { up: 'z', r: 0 }); k.print([0, 0, .0012], [.14, .2], PRINTS.table); k.box(k.of('gloss', 0x9a2f28), [0, .09, .002], [.02, .012, .004], { r: .002 }); });
    },
  },

  // For paper: 0 moulded, round and black; 1 of wire mesh; 2 square, with a bag in it
  basket: {
    size: [.33, .36, .33], shapes: 3, dress: (r) => [r.pick([0x37383b, 0x4a4f4c, 0x5b4a3c, 0x54575c])],
    make(k, { shape, r }) {
      const body = shape === 1 ? k.of('powder', 0x363738, { wear: .8 }) : k.of('plastic', 0xffffff, { tint: 1, gloss: .2, grime: .7 }), paper = k.of('paper', PAPER, { grime: .2, wear: 0 });
      if (shape === 0) k.lathe(body, [[0, .004], [.098, .004, .004], [.102, 0, .002], [.108, 0, .006], [.134, .296, .002], [.141, .3, .002], [.1415, .311, .003], [.134, .312, .002], [.13, .3], [.103, .012, .008], [0, .009]]);
      if (shape === 1) {
        const n = 40, R0 = .1, R1 = .135, h = .3; k.lathe(body, [[0, .003], [.1, .003, .002], [.102, .016, .002], [.098, .016]]); k.tube(body, Array.from({ length: 24 }, (_, i) => [R1 * Math.sin(i / 24 * 2 * PI), h, R1 * Math.cos(i / 24 * 2 * PI)]), .008, { closed: true });
        if (k.lod < 2) { for (const s of pair) k.ring(n, (i, a) => { const m = 5, p = Array.from({ length: m + 1 }, (_, j) => { const t = j / m, q = s * t * .55, R = R0 + (R1 - R0) * t; return [R * Math.sin(q), .01 + (h - .01) * t, R * Math.cos(q)]; }); k.tube(body, p, .0022, { ends: false }); }); }
        else { const v = k.veil(body, .3); for (const s of pair) k.grid(v, 12, 1, (i, j) => { const a = s * i / 12 * 2 * PI, R = j ? R1 : R0; return [R * Math.sin(a), .01 + j * (h - .01), R * Math.cos(a)]; }, { wrap: true }); }
      }
      if (shape === 2) {
        k.loft(body, [{ y: 0, w: .19, d: .19, corner: .03 }, { y: .3, w: .27, d: .27, corner: .04 }, { y: .302, w: .285, d: .285, corner: .045 }, { y: .315, w: .285, d: .285, corner: .045 }], { wall: .003 });
        // the bag: up from inside, over the rim and a hand down the outside, in folds
        const bag = k.of('plastic', 0xd6d5cc, { gloss: .5, wear: 0, grime: .5 }), n = [96, 48, 20, 12][k.lod], sq = (a, R) => { const c = Math.cos(a), s = Math.sin(a), q = R / (Math.abs(c) ** 11 + Math.abs(s) ** 11) ** (1 / 11); return [q * s, q * c]; }, f = (a, j) => .6 * Math.sin(a * 11 + j) + .4 * Math.sin(a * 17 + 2.3 * j);
        const rows = [[.225, .1435, 1, .014], [.27, .1445, .7, 0], [.309, .1445, .2, 0], [.3185, .1425, .1, 0], [.3185, .1375, .1, 0], [.3, .1305, .3, 0], [.2, .118, .8, 0], [.12, .102, 1, 0]];
        k.grid(bag, n, rows.length - 1, (i, j) => { const a = i / n * 2 * PI, [y, R, w, e] = rows[j], [x, z] = sq(a, R + .0028 * w * (1 + f(a, j * .35)) * (j < 4 ? 1 : -1)); return [x, y + e * f(a, 1), z]; }, { wrap: true });
      }
      for (let i = [3, 5, 2][shape]; i > 0; i--) { const a = r.range(-PI, PI), q = r.range(.02, .055), d = r.range(.06, .085); k.wad(paper, [q * Math.sin(a), .012 + d / 2 + (i > 2 ? .05 : 0), q * Math.cos(a)], d); }
    },
  },

  // On a desk, on a shelf or half in a wall. 0: push buttons, 1: a dial. It is off the hook nowhere: one of them rings
  phone: {
    size: [.29, .165, .28], shapes: 2, dress: (r, n) => [n ? r.pick([0x2a2a2c, 0x8c2a22, 0xcfc8b2, 0x39473c]) : r.pick([0xcdc6b0, 0x2a2b2d, 0x8f8a7e, 0x6d7a78])],
    make(k, { shape, r }) {
      const p = k.of('gloss', 0xffffff, { tint: 1, gloss: shape ? .3 : -.5, wear: .6, grime: .6 }), black = k.of('rubber', BLACK), dark = k.of('dark', 0x121212);
      const handset = (y, z, turn) => k.at([0, y, z], turn, () => {   // 21 cm long, thin where it is held, and two cups
        k.tube(p, [[-.085, .012, 0], [-.045, .03, 0, .05], [.045, .03, 0, .05], [.085, .012, 0]], .03, { section: [.036, .022, .009], up: [0, 1, 0], size: (t) => [1 + .25 * Math.abs(2 * t - 1) ** 2, 1] });
        for (const s of pair) k.at([s * .086, .002, 0], [0, 0, s * .1], () => { k.loft(p, [{ y: -.017, w: .046, d: .05, corner: .022 }, { y: -.012, w: .054, d: .058, corner: .026 }, { y: .012, w: .054, d: .056, corner: .026 }, { y: .021, w: .04, d: .042, corner: .02 }], { r: .003 }); k.near(0, () => k.ring(6, (i) => k.drum(dark, [0, -.0174, i ? .009 : 0], .003, .0006))); });
      });
      if (!shape) {
        // a wedge, higher at the back; the handset lies along its left side
        k.at([0, 0, 0], [-PI / 2], () => k.extrude(p, poly(k, [[.105, .004, .004], [-.105, .004, .004], [-.108, .052, .012], [-.075, .062, .02], [.09, .031, .012], [.108, .018, .008]]), .205, { r: .006 }));
        const a = .185, top = (z) => .062 - (z + .075) * .188; k.at([.034, top(.004) + .001, .004], [0, a], () => {
          k.box(k.of('plastic', 0x3a3b3c, { tint: 0 }), [0, .001, .022], [.094, .004, .118], { r: .001, corner: .004 });
          for (let i = 0; i < 12; i++) k.loft(k.of('plastic', 0xd6d2c4, { gloss: .3, wear: .4 }), [{ y: .002, w: .021, d: .016, corner: .003, x: (i % 3 - 1) * .028, z: -.018 + Math.floor(i / 3) * .0245 }, { y: .0075, w: .018, d: .013, corner: .003, x: (i % 3 - 1) * .028, z: -.018 + Math.floor(i / 3) * .0245 }], { r: .001, open: 'bottom' });
          k.box(k.of('mirrorglass', 0x2b322c), [0, .002, -.068], [.094, .004, .028], { r: .001 }); k.print([-.0, .0042, -.0425], [.09, .012], PRINTS.handwriting, { turn: [0, -PI / 2] });
          for (let i = 0; i < 4; i++) k.box(k.of('plastic', i ? 0x9a9688 : 0x8c3a30), [-.035 + i * .0233, .003, .09 - .003], [.018, .005, .008], { r: .0012 });
        });
        for (const z of pair) k.box(p, [-.068, top(z * .05) + .004, z * .05], [.046, .024, .018], { r: .006, turn: [0, a] });
        k.at([-.068, top(0) + .022, 0], [0, a], () => handset(0, 0, [PI / 2]));
      } else {
        // the old kind: a body like a saddle, a dial with ten holes, the handset across the top
        k.loft(p, [{ y: .004, w: .2, d: .215, corner: .03 }, { y: .018, w: .204, d: .22, corner: .032 }, { y: .05, w: .17, d: .15, corner: .03, z: -.03 }, { y: .078, w: .13, d: .085, corner: .025, z: -.052 }, { y: .092, w: .118, d: .066, corner: .022, z: -.055 }], { r: .006 });
        k.mirror(() => { k.box(p, [.064, .1, -.055], [.022, .03, .05], { r: .006 }); k.tube(k.of('chrome', 0xb8b8b8), [[.042, .092, -.055], [.042, .102, -.055]], .012); });
        k.at([0, .0515, .05], [0, -1.12], () => { k.lathe(p, [[.055, -.006], [.052, .002, .003], [.047, .003]], { turn: [0, PI / 2] }); k.extrude(k.of('gloss', 0xc9c4b4), circle(k, .098), .003, { r: 0 }); k.at([0, 0, .006], [0], () => k.extrude(k.of('gloss', 0x2a2a2a, { gloss: .3 }), circle(k, .09), .0025, { r: .0008, holes: k.lod > 1 ? [] : Array.from({ length: 10 }, (_, i) => circle(k, .0135, .0325 * Math.cos(i * .5 + .5), .0325 * Math.sin(i * .5 + .5))) })); k.at([0, 0, .008], [0], () => k.extrude(k.of('paper', PAPER), circle(k, .032), .002)); k.sheet(k.of('chrome', 0xbbbbbb), [[.03, -.024], [.047, -.034], [.048, -.032]], .001, .003); });
        handset(.135 - .02, -.055, [0]);
      }
      k.mirror(() => { for (const z of pair) k.drum(black, [.08, 0, z * .085], .014, .005, { r: .001 }); });
      // the coiled lead, from under the one end of it round to its side
      if (!shape) k.coil(black, [[-.066, .06, .1], [-.09, .02, .125], [-.128, .006, .09], [-.13, .006, .01], [-.112, .008, -.05], [-.1, .014, -.065]], .0028, .0108, .0072); else k.coil(black, [[-.09, .098, -.05], [-.128, .06, -.03], [-.13, .008, .02], [-.12, .007, .07], [-.098, .01, .06]], .0028, .0108, .0072);
      k.cable(black, [[.04, .015, -.104], [.05, .004, -.118], [.09, .003, -.125]], .0045);
    },
  },

  // Water by the bottle, upside down on a cabinet that hums
  watercooler: {
    size: [.5, 1.52, .5], shapes: 2, dress: (r) => [r.pick([0xd8d5c9, 0xcfd1cc, 0xb9b8ae])],
    make(k, { shape, r }) {
      const p = k.of('melamine', 0xffffff, { tint: 1, grime: .7 }), black = k.of('plastic', 0x3a3c3d), dark = k.of('dark', 0x101112), chrome = k.of('chrome', 0xb9bbbc), W = .31, D = .31, h = .965;
      k.box(black, [0, .03, -.01], [W - .02, .06, D - .03], { r: .003 }); k.box(p, [0, .06 + .29, 0], [W, .58, D], { r: .004, corner: .022 }); k.box(p, [0, .885, 0], [W, .16, D], { r: .004, corner: .022 }); k.box(p, [0, .72, -.045], [W - .0015, .166, D - .0915], { r: .003, corner: .02 });
      // the recess between: a dark back, two taps, a tray with a grating
      k.mirror(() => k.box(p, [W / 2 - .0125, .72, .1], [.024, .182, .099], { r: .004 })); k.box(black, [0, .72, .111], [W - .046, .175, .006]);
      k.near(0, () => k.box(p, [0, .885, D / 2 + .001], [W - .07, .085, .003], { r: .001, up: 'z', corner: .012 }));
      for (const s of pair) k.at([s * .062, .785, .112], [0], () => {
        const c = k.of('gloss', s < 0 ? 0xa32c22 : 0x27538a, { wear: .7 }), w = k.of('gloss', 0xd9d8d2);
        k.tube(w, [[0, 0, 0], [0, 0, .03]], .024); k.lathe(w, [[.007, -.03], [.0085, -.028, .002], [.014, -.002, .004], [.0145, .016, .004], [0, .018]], { at: [0, 0, .036] }); k.at([0, .018, .036], [0, .35], () => k.box(c, [0, .003, .01], [.026, .007, .05], { r: .003 }));
      });
      k.loft(black, [{ y: .628, w: .2, d: .085, corner: .012, z: .155 }, { y: .65, w: .222, d: .1, corner: .014, z: .155 }], { r: .002 }); k.near(1, () => { for (let i = 0; i < 9; i++) k.box(chrome, [-.088 + i * .022, .652, .155], [.005, .003, .08], { r: .001 }); });
      // a door under it, or slots
      if (shape) { k.box(p, [0, .35, D / 2 + .004], [W - .03, .5, .012], { r: .003, up: 'z', corner: .01 }); k.box(black, [W / 2 - .04, .53, D / 2 + .013], [.016, .08, .008], { r: .003 }); } else k.vent(p, [0, .24, D / 2 + .0005], [.2, .19], 13);
      // the collar, and the bottle: nineteen litres, ribs round it, and what is left in it
      k.lathe(p, [[.15, h - .002], [.146, h + .012, .006], [.1, h + .022, .01], [.075, h + .008], [.05, h + .006]]);
      const b = k.of('clearplastic', 0x7fb0cc, { grime: .5 }), water = k.of('clearplastic', 0x4a86ac, { grime: 0 }), y0 = h - .01, R = .135, line = [[.026, y0], [.028, y0 + .06, .012], [.07, y0 + .085, .03], [R - .004, y0 + .13, .03]], top = y0 + .49, level = shape ? y0 + .2 : y0 + .36;
      k.lathe(water, [...line.map(([a, y, q]) => [a - .003, y + .003, q]), [R - .006, level], [0, level]]);
      for (let i = 0, y = y0 + .17; i < 4; i++, y += .078) line.push([R, y, .01], [R, y + .028, .006], [R - .007, y + .036, .006], [R - .007, y + .044, .006], [R, y + .052, .006]);
      k.lathe(b, [...line, [R, top - .02, .03], [R - .035, top, .012], [R - .045, top - .008, .008], [0, top - .012]]);
      // paper cups in their tube at the side; the grille and the lead behind
      k.at([W / 2 + .042, .62, -.03], [0], () => { k.lathe(k.of('clearplastic', 0xc8ccca), [[.03, .02], [.0385, .03, .004], [.0385, .33, .002], [.036, .333]]); k.lathe(p, [[.03, .012], [.042, .014, .003], [.042, .04, .003], [.0395, .04]]); k.box(p, [-.028, .2, 0], [.03, .03, .03]); const cup = k.of('paper', 0xe6e4da, { wear: 0 }); k.lathe(cup, [[.0235, 0], [.034, .085, .001], [.0355, .087, .001]], { at: [0, -.03, 0] }); k.lathe(cup, [[.033, .055], [.035, .25], [0, .25]]); k.near(0, () => k.lathe(cup, Array.from({ length: 19 }, (_, i) => [i & 1 ? .0368 : .0342, .07 + i * .01]))); });
      k.at([0, .35, -D / 2 - .014], [PI], () => { k.near(1, () => { const pts = []; for (let i = 0; i < 9; i++) { const s = i & 1 ? 1 : -1; pts.push([-s * .11, -.2 + i * .05, 0], [s * .11, -.2 + i * .05, 0]); } k.tube(k.of('powder', 0x1a1a1a), pts, .006, { bend: .022 }); }); k.box(dark, [0, 0, -.008], [.24, .44, .004]); });
      k.cable(k.of('rubber', BLACK), [[-.1, .1, -D / 2], [-.12, .03, -D / 2 - .035], [-.16, .006, -D / 2 - .02], [-.2, .005, -D / 2 - .06]], .008);
      if (r() < .5) k.lathe(k.of('paper', 0xe6e4da, { wear: 0 }), [[0, .003], [.0235, 0, .001], [.034, .085, .001], [.0355, .087, .001], [.032, .085], [.022, .004]], { at: [-.08, .655, .155] });
    },
  },
};
