// Crafted props (docs/models.md): the sports centre's.
import { poly, rect } from './kit.js';

const PI = Math.PI, pair = [-1, 1];

export const SPORT = {
  // Slats on steel, to sit on and tie a shoe: as long as is asked for. 0: varnished hardwood on square tube, 1: the same gone grey on galvanised legs, 2: slabs on cast ends
  bench: {
    size: (w, d, h) => [w, h, d], sized: true, shapes: 3, dress: (r, n) => [n === 1 ? r.pick([0xa39a88, 0x9c8f78]) : r.pick([0x9c7a56, 0xab8a64, 0x83644a])],
    make(k, { shape, w, d, h }) {
      const wood = k.of(shape === 1 ? 'wood' : 'varnish', 0xffffff, { tint: 1, wear: 1.5, grime: .5 }), steel = shape === 1 ? k.of('zinc', 0xa4a8a8, { grime: .7 }) : k.of('powder', shape ? 0x3a3d40 : 0x3a4a56, { wear: 1.5, grime: .6 }), rubber = k.of('rubber', 0x303133), bolt = k.of('chrome', 0xb0b2b2), D = Math.min(.4, d - .06), L = w - .06, n = shape === 2 ? 3 : 4, T = shape === 2 ? .045 : .028, gap = .012, S = (D - gap * (n - 1)) / n;
      const legs = L > 2.1 ? 3 : 2, x0 = L / 2 - Math.min(.28, L * .18);
      for (let i = 0; i < n; i++) k.box(wood, [0, h - T / 2, (i - (n - 1) / 2) * (S + gap)], [L, T, S], { r: .005, corner: .008 });
      for (let i = 0; i < legs; i++) {
        const x = legs === 2 ? (i ? x0 : -x0) : (i - 1) * x0, top = h - T;
        k.at([x, 0, 0], [0], () => {
          if (shape === 2) { k.at([0, 0, 0], [PI / 2], () => k.extrude(steel, poly(k, [[-D / 2, top, .01], [-D / 2 + .03, top - .06, .03], [-.05, top * .5, .12], [-D / 2 + .02, .03, .03], [-D / 2 + .01, 0, .004], [-D / 2 + .1, 0, .01], [-.02, .07, .05], [.02, .07, .05], [D / 2 - .1, 0, .01], [D / 2 - .01, 0, .004], [D / 2 - .02, .03, .03], [.05, top * .5, .12], [D / 2 - .03, top - .06, .03], [D / 2, top, .01]].reverse()), .03, { r: .006 })); }
          else {
            const z = D / 2 - .035; k.tube(steel, [[0, .014, -z], [0, top - .019, -z, .035], [0, top - .019, z, .035], [0, .014, z]], .038, { section: [.038, .038, .005], up: null });
            k.tube(steel, [[0, .1, -z], [0, .1, z]], .025, { section: [.025, .025, .004] }); for (const s of pair) { k.lathe(rubber, [[0, 0], [.019, 0, .003], [.02, .012, .003], [.014, .016]], { at: [0, 0, s * z] }); }
          }
          for (let j = 0; j < n; j++) k.lathe(bolt, [[.0085, 0], [.008, .0015, .001], [.003, .003], [0, .003]], { at: [0, h - .0008, (j - (n - 1) / 2) * (S + gap)] });
        });
      }
      if (shape !== 2 && legs) { k.tube(steel, [[-x0, .098, 0], [x0, .098, 0]], .025, { section: [.025, .025, .004] }); }
    },
  },

  // Somebody ran here, on the spot. Its console is at -z, where they looked
  treadmill: {
    size: [.96, 1.5, 2.04], shapes: 2, dress: (r) => [r.pick([0x4a4d50, 0xb9bab3, 0x55595c])],
    make(k, { shape, r }) {
      const shell = k.of('plastic', 0xffffff, { tint: 1, wear: .8, grime: .7 }), steel = k.of('powder', 0xb4b5af, { wear: 1.2, grime: .6 }), black = k.of('plastic', 0x343538, { grime: .7 }), rubber = k.of('rubber', 0x323336, { grime: .9 }), pad = k.of('foam', 0x343638), alu = k.of('brushed', 0xa9abab), L = 1.96, zf = -L / 2 + .06, zb = L / 2 - .02, y = .19;
      // the frame: two long channels, the deck between them, the belt round two rollers
      k.mirror(() => {
        k.box(steel, [.37, y - .045, .12], [.045, .085, L - .32], { r: .005 });
        k.loft(black, [{ y: y + .0, w: .125, d: L - .54, corner: .014, x: .352, z: .22 }, { y: y + .022, w: .12, d: L - .545, corner: .014, x: .352, z: .22 }], { r: .006 }); k.near(1, () => { for (let i = 0; i < 5; i++) k.box(rubber, [.322 + i * .015, y + .0225, .24], [.006, .002, L - .64], { r: .001 }); });
        k.loft(black, [{ y: .05, w: .1, d: .13, corner: .02, x: .372, z: zb - .07 }, { y: y + .036, w: .094, d: .11, corner: .02, x: .372, z: zb - .07 }], { r: .01 });
        k.lathe(rubber, [[0, 0], [.03, 0, .003], [.032, .02, .003], [.018, .024], [.018, .06]], { at: [.372, 0, zb - .08] }); k.wheel({ tyre: rubber, hub: black }, [.372, .035, zf + .04], .07, .03);
      });
      const belt = k.of('rubber', 0x38393c, { grime: 1 }), z0 = zf + .36, z1 = zb - .055, R = .024, line = [[z0, y + .018], [z1, y + .018, R], [z1 + R, y + .018 - R, R], [z1, y + .018 - 2 * R, R], [z0, y + .018 - 2 * R]];
      k.at([0, 0, 0], [-PI / 2], () => k.sheet(belt, line.map(([z, h, q]) => [z, h, q]), .5, .003, { r: 0, edge: 0 })); k.tube(alu, [[-.32, y + .018 - R, z1], [.32, y + .018 - R, z1]], .042);
      k.near(1, () => { for (const s of pair) k.box(k.of('gloss', 0xc9a227, { wear: 2 }), [s * .236, y + .0205, (z0 + z1) / 2], [.006, .0008, z1 - z0 - .02], { r: 0 }); });
      // the hood over the motor
      k.loft(shell, [{ y: .045, w: .8, d: .38, corner: .06, z: zf + .2 }, { y: .16, w: .82, d: .4, corner: .07, z: zf + .2 }, { y: .235, w: .78, d: .35, corner: .08, z: zf + .185 }, { y: .262, w: .64, d: .24, corner: .08, z: zf + .165 }], { smooth: true, r: .01 }); k.vent(shell, [0, .13, zf + .001], [.3, .06], 6, { turn: [PI] });
      // uprights that lean back towards the runner, rails in foam, and what there is to look at
      k.mirror(() => {
        k.tube(steel, [[.385, .1, zf + .24], [.385, 1.12, zf + .33, .1], [.33, 1.22, zf + .34]], .07, { section: [.045, .085, .018], up: [0, 0, 1] }); k.loft(shell, [{ y: .08, w: .075, d: .15, corner: .02, x: .39, z: zf + .24 }, { y: .3, w: .066, d: .115, corner: .02, x: .387, z: zf + .255 }], { r: .008 });
        k.tube(steel, [[.385, .98, zf + .32], [.385, .985, zf + .44, .04], [.385, .93, zf + .78, .05], [.385, .8, zf + .8]], .032); k.tube(pad, [[.385, .982, zf + .46], [.385, .935, zf + .752]], .046, { round: true });
      });
      k.at([0, 1.22, zf + .33], [0, .28], () => {
        // the console: a wedge of moulded plastic, a window of dark glass, a mat of flat buttons
          k.loft(shell, [{ y: -.05, w: .5, d: .16, corner: .05, z: -.01 }, { y: 0, w: .78, d: .3, corner: .07 }, { y: .035, w: .8, d: .33, corner: .08 }, { y: .05, w: .77, d: .3, corner: .07 }], { r: .008 });
          k.box(black, [0, .052, -.025], [.62, .006, .2], { r: .002, corner: .03 }); k.box(k.of('mirrorglass', 0x15100f), [0, .0555, -.065], [.4, .003, .085], { r: .001, corner: .008 });
          k.near(1, () => { for (let i = 0; i < 4; i++) k.box(k.of('dark', 0x2c0f0d, { grime: 0 }), [-.14 + i * .093, .0579, -.065], [.06, .0006, .034], { r: 0 }); for (let i = 0; i < 10; i++) k.loft(k.of('vinyl', i === 0 ? 0xa03226 : i === 9 ? 0x2f6b45 : 0x8d9190), [{ y: .055, w: i % 9 ? .032 : .05, d: .024, corner: .005, x: -.23 + i * .051, z: .035 }, { y: .058, w: i % 9 ? .029 : .046, d: .021, corner: .005, x: -.23 + i * .051, z: .035 }], { open: 'bottom' }); });
          k.mirror(() => { k.lathe(black, [[.047, .02], [.047, .055, .004], [.04, .056], [.038, .03], [0, .03]], { at: [.34, 0, -.06] }); });
          k.lathe(k.of('gloss', 0xb02a20), [[.012, .05], [.013, .064, .004], [0, .066]], { at: [0, 0, .105] }); k.cable(k.of('canvas', 0xb03a2c), [[0, .062, .108], [.03, .045, .165], [.06, -.1, .19], [.055, -.24, .17]], .004);
          k.box(shell, [0, .058, -.135], [.5, .02, .012], { r: .004 });
      });
      k.tube(steel, [[-.36, .93, zf + .315], [.36, .93, zf + .315]], .038); k.tube(pad, [[-.22, .93, zf + .315], [.22, .93, zf + .315]], .05, { round: true });
      k.cable(rubber, [[-.2, .06, zf + .02], [-.26, .01, zf - .02], [-.36, .006, zf + .01]], .009);
      if (shape) { const at = (z) => .982 - .16 * (z - .46) + .026; k.cloth(k.of('terry', 0xd8d4c6, { grime: .4 }), [.36, 1.1, zf + .6], [.7, .32], { solids: [{ rod: [.385, .985, zf + .4, .385, .932, zf + .77, .024] }, { box: [.385, .6, zf + .29, .05, 1.2, .1] }], pins: [.12, .36, .62, .88].map((v) => [.46, v, .385, at(.6 + (v - .5) * .3), zf + .6 + (v - .5) * .29]), thick: .008, stiff: .5, crumpled: .12, time: 110 }); }
    },
  },
};
