// Crafted props (docs/models.md): what lies on and stands round the desks. About 1985 to 1997.
import { PRINTS } from './finishes.js';
import { poly, rect, circle } from './kit.js';

const PI = Math.PI, pair = [-1, 1];
const BLACK = 0x35363a, PAPER = 0xe9e5d8, CHROME = 0xb6b8b9;

// A sheet of paper, w across and d from its head to its foot, lying at (0, 0, 0) with its head towards -z, printed with `which`.
// lift(u, v): how high it is at u (left to right) and v (head to foot), 0..1. Its back is blank
export function sheetOf(k, w, d, which, { lift = () => 0, paper = PAPER, sheer = .0002 } = {}) {
  const n = [10, 6, 3, 2][k.lod], m = [12, 7, 3, 2][k.lod], P = (u, v) => [(u - .5) * w, lift(u, v), (v - .5) * d];
  const blank = k.of('paper', paper, { grime: .2, wear: 0 });
  k.grid(blank, n, m, (i, j) => P(1 - i / n, j / m));
  if (k.lod < 3 && which !== null) k.page(k.of('print', paper), n, m, (u, v) => { const p = P(u, 1 - v); return [p[0], p[1] + sheer, p[2]]; }, which);
  else k.grid(blank, n, m, (i, j) => { const p = P(i / n, j / m); return [p[0], p[1] + sheer, p[2]]; });
}

export const DESKTOP = {
  // A stoneware mug, 82 mm across and 95 high, glazed: 0 with the dregs of somebody's coffee, 1 taller and dry, a spoon in it
  mug: {
    size: [-.046, 0, -.046, .078, .112, .046], shapes: 2,
    dress: (r) => [r.pick([0xd9d4c4, 0xd9d4c4, 0x7c4636, 0x41646a, 0xb08a44, 0x40507a, 0x8a3a34])],
    make(k, { shape, r }) {
      const glaze = k.of('ceramic', 0xffffff, { tint: 1, wear: .7, grime: .45 }), white = k.of('ceramic', 0xd8d3c4, { grime: .7 }), R = shape ? .0375 : .041, H = shape ? .102 : .094, t = .0042;
      // the foot ring, up the outside, over a round lip and down inside
      k.lathe(glaze, [[0, .0035], [R - .012, .0035], [R - .008, 0, .0012], [R - .002, .0008, .0025], [R, .011, .005], [R, H - .004, .003], [R - t / 2, H, t / 2]]);
      k.lathe(white, [[R - t / 2, H], [R - t, H - .0035, .0018], [R - t - .0004, .014, .007], [R - .018, .0095], [0, .0095]]);
      // the handle: a strap bent round, thicker where it is stuck on
      k.tube(glaze, [[R - .002, H - .02, 0], [R + .025, H - .014, 0, .013], [R + .028, H * .36, 0, .022], [R - .002, H * .22, 0]], .01, { section: [.0095, .0145, .0042], up: [0, 0, 1] });
      const full = shape === 0 ? .048 : .016, coffee = k.of('gloss', 0x3b2314, { grime: .2 });
      k.lathe(coffee, [[R - t - .0001, full], [0, full + .0004]]);
      // what stood in it longer, and where it was drunk from
      const tide = k.of('ceramic', 0x8a6640, { grime: .2 });
      k.near(1, () => {
        for (const [y, h] of shape === 0 ? [[full + .014, .0035], [H - .02, .0016]] : [[.034, .003], [.058, .0014]]) k.lathe(tide, [[R - t - .0009, y + h], [R - t - .0009, y]]);
      });
      // a band of something printed on the side, gone faint
      const n = [8, 4, 2, 2][k.lod];
      if (!shape && k.lod < 3) k.page(k.of('print', 0xffffff, { tint: 1 }), n, 2, (u, v) => { const a = -.62 + 1.24 * u + 1.9, q = R + .0008; return [Math.sin(a) * q, .025 + v * .045, Math.cos(a) * q]; }, PRINTS.stamp);
      if (shape) { const steel = k.of('brushed', CHROME); k.tube(steel, [[-.006, .02, .004], [-.02, .09, -.002], [-.026, .1115, -.004]], .0035, { section: [.0032, .0016, .0007], up: [0, 0, 1] }); k.loft(steel, [{ y: .0105, w: .016, d: .024, corner: .008, x: -.003, z: .006 }, { y: .0135, w: .019, d: .028, corner: .0095, x: -.0036, z: .006 }]); }
    },
  },

  // A pot of pencils. 0: a tin with its paper label, pencils, a ballpoint, a steel rule; 1: black plastic, scissors and a felt tip
  pencils: {
    size: [-.06, 0, -.06, .06, .235, .06], shapes: 2,
    make(k, { shape, r }) {
      const H = .103, R = .037;
      if (!shape) {
        const tin = k.of('zinc', 0xaaaaa2, { wear: 1.4, grime: .7 });
        k.lathe(tin, [[0, .0015], [R - .002, .0015], [R - .0015, 0], [R + .0012, .001, .001], [R, .004], [R, H - .003], [R + .0016, H, .0016], [R - .0008, H + .002, .0012], [R - .002, H - .002], [R - .0022, .005], [0, .005]]);
        const band = r.pick([0x8c4a36, 0x3f5c70, 0x9a7c34]);
        k.near(2, () => { const paint = k.of('powder', band, { grime: .7 }); k.lathe(paint, [[R + .0006, .016], [R + .0006, H - .016]]); });
        k.near(1, () => { const n = [20, 10][k.lod]; k.page(k.of('print', 0xcdc6b0), n, 2, (u, v) => { const a = -1.2 + 2.4 * u, q = R + .0012; return [Math.sin(a) * q, .03 + v * .045, Math.cos(a) * q]; }, PRINTS.stamp); });
      } else {
        const black = k.of('plastic', BLACK, { wear: 1, grime: .7 });
        k.lathe(black, [[0, .003], [R - .002, .003], [R, 0, .003], [R + .001, .006, .004], [R + .002, H - .002, .002], [R, H + .001, .0018], [R - .002, H - .002], [R - .0025, .008], [0, .008]]);
      }
      // what stands in it: each leans from somewhere on the bottom against somewhere on the rim
      const hex = poly(k, Array.from({ length: 6 }, (_, i) => [.0038 * Math.cos(i * PI / 3), .0038 * Math.sin(i * PI / 3)]));
      const lean = (i, n, len) => {
        const a = i / n * 2 * PI + r.range(-.4, .4), b = a + PI + r.range(-.7, .7), from = [Math.sin(b) * r.range(.004, .024), .009, Math.cos(b) * r.range(.004, .024)], to = [Math.sin(a) * (R - .007), H - .002, Math.cos(a) * (R - .007)];
        const d = to.map((v, q) => v - from[q]), l = Math.hypot(...d);
        return [from, (t) => from.map((v, q) => v + d[q] / l * t)];
      };
      const n = shape ? 4 : 6, wood = k.of('wood', 0xc9a06c, { wear: 0 }), lead = k.of('gloss', 0x2c2c2e), colours = [0xb99327, 0xb99327, 0xa63c2c, 0x2b4e72, 0x3b6a45, 0x2d2b2c];
      const stick = k.lod < 2 ? hex : hex.filter((p, i) => !(i % 2));
      for (let i = 0; i < n; i++) {
        const len = r.range(.13, .185), [a, at] = lean(i, n, len), c = r.pick(colours), up = r() < .75, q = r();
        const paint = k.of('gloss', c, { wear: 1.6 });
        if (shape === 1 && i < 2) continue;
        if (k.lod > 2 && i > 2) continue;
        k.sweep(paint, [a, at(len - .024)], stick);
        if (up) {   // sharpened: the wood bare in a cone, the point of it black
          k.sweep(wood, [at(len - .024), at(len - .005)], hex, { size: (t) => 1 - .74 * t, ends: false });
          k.sweep(lead, [at(len - .005), at(len)], hex, { size: (t) => .26 - .22 * t });
        } else {   // the other way up: its rubber in a band of tin
          k.tube(k.of('brushed', 0xb8a35c), [at(len - .024), at(len - .012)], .0082);
          k.tube(k.of('rubber', 0xb06a62, { wear: 1.4 }), [at(len - .012), at(len - .001)], .0074, { round: true });
        }
      }
      if (!shape) {
        const [a, at] = lean(1.5, 6), body = k.of('clearplastic', 0xb9c4c8), ink = k.of('plastic', 0x23324e);
        k.tube(ink, [a, at(.11)], .0022); k.tube(body, [a, at(.115)], .0075, { section: [.0072, .0072, .0024] }); k.tube(ink, [at(.115), at(.15)], .0095); k.tube(k.of('gloss', 0x23324e), [at(.15), at(.158)], .006, { round: true }); k.tube(ink, [at(.112).map((v, q) => v + (q === 2 ? .006 : 0)), at(.146).map((v, q) => v + (q === 2 ? .0062 : 0))], .002);
        k.near(1, () => k.at([.006, .006, -.006], [.3, -.14, .16], () => { const rule = k.of('clearplastic', 0xd8cf9a, { grime: .4 }); k.box(rule, [0, .082, 0], [.028, .164, .0022], { r: .0006, up: 'z', corner: .003 }); for (let i = 0; i < 20; i++) k.box(k.of('dark', 0x2a2618), [-.014 + (i % 5 ? .0025 : .0045), .012 + i * .0076, .0016], [i % 5 ? .005 : .009, .0006, .0002], { r: 0 }); }));
      } else {
        // scissors, points down: what stands out are the two rings of their handles
        k.at([.004, .006, -.004], [.5, 0, -.09], () => {
          const steel = k.of('steel', 0xb4b6b8, { wear: 1.2 }), grip = k.of('gloss', 0x2b2c30, { wear: 1.4 });
          for (const s of pair) {
            k.tube(steel, [[s * .002, 0, s * .0012], [s * .007, .07, s * .0012], [-s * .004, .112, s * .0012]], .003, { section: [.008, .0022, .0008], up: [0, 0, 1], size: (t) => [.25 + .75 * t, 1] });
            k.tube(grip, [[-s * .004, .11, s * .0012], [-s * .012, .134, 0, .01]], .007, { section: [.008, .006, .0028], up: [0, 0, 1] });
            const cx = -s * .024, cy = .152, ry = .022, rx = .0165;
            k.tube(grip, Array.from({ length: 14 }, (_, i) => { const t = i / 14 * 2 * PI; return [cx + Math.cos(t) * rx - s * .2 * Math.sin(t) * ry * .5, cy + Math.sin(t) * ry, 0]; }), .007, { closed: true });
          }
          k.drum(k.of('brushed', CHROME), [0, .083, -.0035], .006, .007, { turn: [0, PI / 2] });
        });
        const [a, at] = lean(.6, 4), body = k.of('gloss', 0x2e3a4c);
        k.tube(body, [a, at(.13)], .012); k.tube(k.of('gloss', 0x8a2a28), [at(.13), at(.165)], .0128, { round: true });
      }
    },
  },

  // A vacuum flask, 32 cm: 0 enamelled steel with two bright bands and a cream cup that screws on for a lid, its handle to one side; 1 all brushed steel, black cup, a carrying strap
  flask: {
    size: [.13, .325, .13], shapes: 2, dress: (r, n) => [n ? 0xffffff : r.pick([0x3f5a4a, 0x86402f, 0x45587a, 0x6a6257, 0x9a7c34])],
    make(k, { shape, r }) {
      const body = shape ? k.of('brushed', 0xb6b8b8, { grime: .55 }) : k.of('enamel', 0xffffff, { tint: 1, wear: 1.6, grime: .55 });
      const bright = k.of('brushed', CHROME, { grime: .4 }), black = k.of('plastic', 0x34353a, { wear: .9, grime: .6 }), cup = shape ? black : k.of('plastic', 0xd8cfb4, { wear: 1, grime: .55 });
      // its foot, a band it stands on; the body; the shoulder; the collar the cup screws over
      k.lathe(shape ? black : bright, [[0, .004], [.044, .004], [.046, 0, .001], [.0525, .001, .002], [.0535, .006, .003], [.0535, .022, .0015], [.0505, .025]]);
      k.lathe(body, [[.0505, .024], [.0505, .196, .002], [.048, .214, .018], [.0368, .232, .012], [.0362, .238]]);
      if (!shape) for (const y of [.048, .176]) k.lathe(bright, [[.0505, y - .006], [.0517, y - .0045, .0015], [.0517, y + .0045, .0015], [.0505, y + .006]]);
      k.lathe(bright, [[.0362, .237], [.0384, .238, .001], [.0384, .246, .0012], [.0362, .247]]);
      // the cup: ridges to turn it by, a flat crown
      k.lathe(cup, [[.0368, .241], [.0415, .243, .0016], [.0415, .254, .0016], [.0398, .256], [.038, .306, .006], [.031, .318, .006], [.012, .3195], [0, .32]]);
      k.near(1, () => k.ring(30, () => k.box(cup, [0, .2485, .0414], [.0032, .011, .002], { r: 0 })));
      if (!shape) {
        // the handle of the cup: stood off from it, for when it is one
        k.tube(cup, [[0, .262, .036], [0, .262, .062, .012], [0, .3, .058, .012], [0, .302, .032]], .009, { section: [.0075, .013, .003], up: [1, 0, 0] });
        // a label half worn away
        const n = [12, 6, 3, 2][k.lod]; if (k.lod < 3) k.page(k.of('print', 0xc9bd98, { grime: .8 }), n, 2, (u, v) => { const a = -.7 + 1.4 * u, q = .0509; return [Math.sin(a) * q, .09 + v * .042, Math.cos(a) * q]; }, PRINTS.plate);
      } else {
        const webbing = k.of('canvas', 0x3b3f36, { grime: .6 });
        for (const y of [.052, .186]) k.lathe(black, [[.0505, y - .008], [.0522, y - .0065, .002], [.0522, y + .0065, .002], [.0505, y + .008]]);
        k.tube(webbing, [[.051, .186, .004], [.06, .17, .006, .02], [.0605, .068, .006, .02], [.051, .052, .004]], .012, { section: [.004, .019, .001], up: [0, 0, 1] });
        for (const y of [.052, .186]) k.box(black, [.053, y, .004], [.007, .016, .024], { r: .002 });
      }
    },
  },

  // A desk fan of nine inches: a heavy oval foot with its piano keys, a neck that tilts, the motor, and a wire guard round three pressed blades
  fan: {
    size: [-.18, 0, -.135, .18, .48, .125], shapes: 2, dress: (r, n) => [n ? r.pick([0x8fa09a, 0x9a8f74]) : r.pick([0xcfc8b2, 0xbdbab0]), r.pick([0x6f9aa4, 0x8aa59a, 0x7d8a9c])],
    make(k, { shape, r }) {
      const p = k.of('plastic', 0xffffff, { tint: 1, wear: .9, grime: .7 }), dim = k.of('plastic', 0xb9b4a4, { grime: .8 }), black = k.of('plastic', 0x35363a), wire = k.of('chrome', 0xb8babb, { wear: .8, grime: .55 }), rubber = k.of('rubber', 0x2f3033);
      // the foot: a low dome, weighted, on three rubber pads; four keys in a row across its front, one down
      k.loft(p, [{ y: .004, w: .212, d: .178, corner: .07, z: .006 }, { y: .012, w: .226, d: .19, corner: .076, z: .006 }, { y: .03, w: .218, d: .184, corner: .072, z: .006 }, { y: .044, w: .17, d: .138, corner: .06 }, { y: .052, w: .09, d: .08, corner: .036, z: -.012 }], { r: .004, smooth: true });
      k.near(1, () => k.ring(3, () => k.drum(rubber, [0, 0, .066], .016, .006)));
      const down = r.int(0, 3);
      for (let i = 0; i < 4; i++) k.box(i ? dim : black, [-.039 + i * .026, i === down ? .0405 : .045, .072], [.022, .012, .026], { r: .003, turn: [0, .22] });
      k.near(1, () => k.print([0, .0375, .0975], [.1, .009], PRINTS.plate, { turn: [0, -.95], paper: 0xaaa79c }));
      // neck: up and back, with the knuckle the head tips on, and its screw
      k.loft(p, [{ y: .045, w: .05, d: .048, corner: .016, z: -.016 }, { y: .12, w: .038, d: .036, corner: .012, z: -.038 }, { y: .2, w: .034, d: .032, corner: .012, z: -.048 }, { y: .232, w: .036, d: .036, corner: .014, z: -.05 }], { r: .004, smooth: true });
      const tilt = shape ? -.1 : .06, yaw = shape ? .26 : -.12;
      k.at([0, .252, -.048], [yaw, tilt], () => {
        const z0 = .048;   // (the head, from the knuckle)
        k.drum(dim, [-.026, 0, 0], .034, .052, { r: .004, turn: [0, 0, -PI / 2] }); k.drum(black, [.028, 0, 0], .022, .012, { r: .002, turn: [0, 0, -PI / 2] });
        k.box(p, [0, .018, .004], [.034, .03, .04], { r: .008 });
        k.at([0, .048, 0], [0], () => {
          // the motor: a drum with a domed back and slots round it, a pin on top to make it swing
          k.lathe(p, [[0, -.066], [.035, -.064, .01], [.056, -.048, .014], [.062, -.01, .003], [.062, .022, .003], [.048, .028, .004], [0, .03]], { turn: [0, PI / 2] });
          k.near(1, () => k.ring(1, () => { for (let i = 0; i < 18; i++) k.at([0, 0, -.026], [0, 0, i / 18 * 2 * PI], () => k.box(k.of('dark', 0x161616), [0, .0614, 0], [.005, .0016, .03], { r: 0 })); }));
          k.drum(black, [0, .058, -.026], .012, .016, { r: .002 }); k.drum(black, [0, .074, -.026], .022, .008, { r: .002 });
          // hub and blades: pressed, each a broad petal with a twist
          k.at([0, 0, z0 + .002], [0], () => {
            k.drum(k.of('brushed', CHROME), [0, 0, -.022], .009, .024, { turn: [0, PI / 2] });
            k.lathe(dim, [[0, -.012], [.028, -.012, .003], [.028, .012, .006], [.016, .021, .008], [0, .023]], { turn: [0, PI / 2] });
            const blade = k.of('gloss', 0xffffff, { tint: 2, wear: .8, grime: .8 }), n = [8, 5, 3, 2][k.lod], m = [6, 4, 2, 2][k.lod], spin = r.range(0, 2);
            for (let b = 0; b < 3; b++) {
              const P = (u, v, back) => {
                const span = 1.55 * Math.sqrt(Math.max(.04, Math.sin(PI * (.16 + .8 * v)))), a = spin + b * 2 * PI / 3 + (u - .5) * span + .5 * v * v, q = .022 + v * (.112 - .012 * (2 * u - 1) ** 2);
                return [Math.sin(a) * q, Math.cos(a) * q, (u - .5) * (-.034 + .01 * v) - .006 * Math.sin(PI * u) - back];
              };
              k.grid(blade, n, m, (i, j) => P(i / n, j / m, 0)); k.grid(blade, n, m, (i, j) => P(1 - i / n, j / m, .0012));
            }
          });
          // the guard: wires from a ring round the motor out to the rim and from the rim in to the badge
          const N = k.lod ? 12 : 22, at = (a, q, z) => [Math.sin(a) * q, Math.cos(a) * q, z0 + z], round = (q, z, d, n = k.lod ? 20 : 34) => k.tube(wire, Array.from({ length: n }, (_, i) => at(i / n * 2 * PI, q, z)), d, { closed: true, ends: false });
          if (k.lod < 1) {
            for (let i = 0; i < N; i++) {
              const a = i / N * 2 * PI;
              k.tube(wire, [at(a, .056, -.036), at(a, .128, -.03, .0), at(a, .16, -.006)].map((q, j) => (j === 1 ? [...q.slice(0, 3), .03] : q.slice(0, 3))), .0026, { ends: false });
              k.tube(wire, [at(a, .16, .004), [...at(a, .13, .036), .032], at(a, .044, .05)].map((q) => q), .0026, { ends: false });
            }
            round(.056, -.036, .004); round(.11, -.0325, .0028); round(.105, .042, .0028);
            round(.161, -.008, .005); round(.161, .006, .005);
          } else if (k.lod < 2) { const v = k.veil(wire, .25); for (const s of pair) k.grid(v, 16, 2, (i, j) => { const a = s * i / 16 * 2 * PI, q = [.16, .12, .045][j]; return at(a, q, [0, .036, .05][j]); }, { wrap: true }); for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * PI; k.tube(wire, [at(a, .16, .004), at(a, .13, .036), at(a, .044, .05)], .0028, { ends: false }); } round(.161, 0, .009, 20); }
          else { const v = k.veil(wire, .2); for (const s of pair) k.grid(v, 12, 1, (i, j) => { const a = s * i / 12 * 2 * PI, q = j ? .16 : .04; return at(a, q, .04 * (1 - j)); }, { wrap: true }); round(.16, 0, .008, 16); }
          // the band that holds the halves, three clips, and the badge
          k.lathe(dim, [[.1608, -.008], [.1642, -.0055, .002], [.1642, .0035, .002], [.1608, .006]], { at: [0, 0, z0], turn: [0, PI / 2] });
          k.near(1, () => { for (let i = 0; i < 3; i++) { const a = i * 2 * PI / 3 + .5; k.box(dim, at(a, .163, -.001), [.014, .01, .018], { r: .002, turn: [0, 0, -a] }); } });
          k.lathe(p, [[.047, .046], [.047, .053, .002], [.03, .058, .006], [0, .059]], { at: [0, 0, z0], turn: [0, PI / 2] });
          k.print([0, 0, z0 + .0596], [.038, .038], PRINTS.stamp, { paper: 0xc4c1b4 });
        });
      });
      k.cable(k.of('rubber', 0x2d2e31), [[0, .022, -.08], [.01, .006, -.115], [.05, .004, -.128], [.085, .004, -.108]], .0062);
    },
  },

  // A radio with a tape in it, 44 cm: two speakers behind their slats, the cassette door between them, the dial over it, piano keys along the top. 0 silver over black, aerial out; 1 all black
  radio: {
    size: [-.24, 0, -.09, .24, .47, .1], shapes: 2, dress: (r, n) => [n ? r.pick([0x3b3c40, 0x44403e]) : r.pick([0x9a9b98, 0x8f8d86])],
    make(k, { shape, r }) {
      const shell = k.of(shape ? 'plastic' : 'melamine', 0xffffff, { tint: 1, wear: 1.3, grime: .6 }), black = k.of('plastic', 0x313236, { wear: 1, grime: .5 }), dark = k.of('dark', 0x111214), chrome = k.of('brushed', CHROME, { grime: .4 }), rubber = k.of('rubber', 0x2a2b2e), W = .43, H = .19, D = .116, f = D / 2;
      k.box(shell, [0, .012 + H / 2, 0], [W, H, D], { r: .012, corner: .03, up: 'z' });
      // the seam between its halves, a face plate proud of the front
      k.box(dark, [0, .012 + H / 2, -.008], [W + .0014, H + .0014, .0024], { r: .0002, corner: .031, up: 'z' });
      k.box(black, [0, .012 + H / 2, f + .001], [W - .022, H - .022, .004], { r: .0012, corner: .022, up: 'z' });
      // speakers: a chrome ring, the cone behind it in the dark, slats across
      for (const s of pair) {
        const x = s * .132, y = .1, R = .067;
        k.at([x, y, f + .003], [0, PI / 2], () => {
          k.lathe(chrome, [[R - .002, 0], [R + .006, 0, .001], [R + .004, .007, .003], [R - .002, .006]]);
          k.lathe(k.of('felt', 0x2b2a29, { grime: .5 }), [[R - .002, .002], [.036, -.0005, .004], [.018, .0005], [0, .005]]);
          if (k.lod < 1) k.lathe(rubber, [[.052, .0012], [.047, .004, .002], [.043, .001]]);
        });
        k.near(1, () => { const n = k.lod ? 7 : 13, step = 2 * R / n; for (let i = 0; i < n; i++) { const q = -R + (i + .5) * step, half = Math.sqrt(R * R - q * q); if (half > .012) k.box(black, [x, y + q, f + .0085], [2 * half - .004, step * .42, .0028], { r: 0 }); } k.box(black, [x, y, f + .0075], [.004, 2 * R - .004, .002], { r: 0 }); });
        k.near(0, () => k.ring(1, () => { for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; k.screw(chrome, [x + Math.cos(a) * .074, y + Math.sin(a) * .074, f + .003], .006); } }));
      }
      // the cassette door: a window with two reels and tape behind smoked plastic
      k.box(chrome, [0, .08, f + .004], [.116, .09, .004], { r: .0014, corner: .008, up: 'z' });
      k.box(dark, [0, .084, f + .0068], [.094, .056, .0024], { r: .0006, corner: .004, up: 'z' });
      k.near(2, () => {
        const white = k.of('plastic', 0xc9c6bb), tape = k.of('gloss', 0x3a2b20);
        for (const s of pair) { k.drum(tape, [s * .022, .084, f + .0082], s < 0 ? .04 : .03, .0004, { turn: [0, PI / 2] }); k.drum(white, [s * .022, .084, f + .0088], .016, .0008, { turn: [0, PI / 2] }); k.near(0, () => { for (let i = 0; i < 6; i++) k.box(dark, [s * .022 + Math.cos(i * PI / 3) * .0045, .084 + Math.sin(i * PI / 3) * .0045, f + .0097], [.0022, .0022, .0006], { r: 0 }); }); }
        k.box(k.of('paper', 0xcfc8b4, { grime: .7 }), [0, .104, f + .0083], [.07, .012, .001], { r: 0 }); k.print([0, .104, f + .009], [.062, .009], PRINTS.handwriting, { paper: 0xcfc8b4 });
        k.box(k.of('clearplastic', 0x8a9298), [0, .084, f + .0106], [.094, .056, .0012], { r: 0 });
      });
      k.print([0, .046, f + .0062], [.07, .014], PRINTS.plate, { paper: 0x9a9b98 });
      // the dial: a long window with its scale and a red needle
      k.box(dark, [0, .162, f + .003], [.17, .03, .0022], { r: .0006, corner: .003, up: 'z' });
      k.print([0, .164, f + .0046], [.158, .022], PRINTS.scale, { paper: 0xcfc6a4 });
      k.box(k.of('gloss', 0xb03428), [r.range(-.06, .06), .164, f + .0054], [.0018, .024, .0006], { r: 0 });
      for (const s of pair) k.near(1, () => k.print([s * .14, .178, f + .0036], [.05, .012], PRINTS.plate, { paper: 0x9a9b98 }));
      // piano keys along the top, one down; two knurled wheels
      const down = r.int(0, 5);
      for (let i = 0; i < 6; i++) k.box(i === 1 ? k.of('gloss', 0x9a2e26) : chrome, [-.0625 + i * .025, .012 + H + (i === down ? .001 : .0055), .026], [.022, .012, .03], { r: .0025 });
      k.box(dark, [0, .012 + H + .0006, .026], [.162, .0016, .036], { r: 0 });
      for (const s of pair) { k.at([s * .158, .012 + H - .002, .022], [0], () => { k.lathe(chrome, [[.017, 0], [.017, .014, .002], [.012, .018, .002], [0, .018]]); k.near(0, () => k.ring(16, () => k.box(chrome, [0, .008, .017], [.0018, .012, .0016], { r: 0 }))); }); }
      // the handle, up over it on two pivots
      for (const s of pair) k.drum(black, [s * (W / 2 - .002), .012 + H - .028, -.012], .024, .012, { turn: [0, 0, -s * PI / 2], r: .002 });
      k.tube(black, [[-(W / 2 + .012), .012 + H - .028, -.012], [-(W / 2 + .006), .012 + H + .052, -.018, .02], [W / 2 + .006, .012 + H + .052, -.018, .02], [W / 2 + .012, .012 + H - .028, -.012]], .016, { section: [.017, .012, .005], up: [0, 0, 1] });
      k.tube(rubber, [[-.09, .012 + H + .052, -.018], [.09, .012 + H + .052, -.018]], .021, { section: [.021, .016, .007], up: [0, 0, 1] });
      // the aerial: thinner with every length
      const root = [.17, .012 + H - .005, -D / 2 + .014], tip = shape ? [-.18, .012 + H + .012, -D / 2 + .012] : [.215, .012 + H + .245, -D / 2 - .004];
      k.drum(black, [root[0], .012 + H - .004, root[2]], .016, .012, { r: .003 });
      const at = (t) => root.map((v, i) => v + (tip[i] - v) * t);
      k.tube(chrome, [at(0), at(.36)], .0058); k.tube(chrome, [at(.36), at(.7)], .0042); k.tube(chrome, [at(.7), at(1)], .0028); k.tube(chrome, [at(1), at(1.02)], .006, { round: true });
      // feet, the battery door and its thumb catch, a lead
      for (const s of pair) for (const z of pair) k.box(rubber, [s * (W / 2 - .035), .008, z * .038], [.036, .01, .018], { r: .002 });
      k.at([0, .012 + H / 2, -f - .0012], [PI], () => { k.near(2, () => { k.box(dark, [0, -.018, -.0006], [.212, .084, .002], { r: 0, corner: .006, up: 'z' }); k.box(shell, [0, -.018, .0004], [.206, .078, .003], { r: .001, corner: .005, up: 'z' }); k.box(black, [0, .016, .0026], [.05, .008, .002], { r: .001 }); }); k.near(1, () => { k.vent(shell, [0, .052, .0004], [.16, .026], 4); for (const s of pair) for (const t of pair) k.screw(chrome, [s * .185, t * .07, 0], .008); }); });
      k.cable(rubber, [[.15, .05, -f - .002], [.17, .012, -f - .02], [.2, .004, -f - .012], [.215, .004, -.02]], .006);
    },
  },

  // Lever arch files. 0: one shut, lying on its back; 1: one open, its rings and what they still hold; 2: two on one another
  binders: {
    size: [.96, .17, .96],
    split(r) {
      const out = [], spots = [[-.23, -.22], [.23, -.2], [-.2, .23], [.22, .22]], open = r.int(0, 3), two = (open + 1 + r.int(0, 2)) % 4;
      for (let i = 0; i < 4; i++) { const [x, z] = spots[i], yaw = r.range(-PI, PI); if (i !== open && i !== two && r() < .34) continue; out.push([x + r.range(-.03, .03), z + r.range(-.03, .03), yaw, i === open ? 1 : i === two ? 2 : 0]); }
      return out;
    },
    shapes: 3, dress: (r) => [r.pick([0x2f4060, 0x6e2e2c, 0x3b3d40, 0x3f5848, 0x8d8a80, 0x9a7a30]), r.pick([0x8d8a80, 0x2f4060, 0x3b3d40, 0x9a7a30])],
    with: (r) => [['sheet', r.range(-.3, .3), .0006, r.range(-.3, .3), r.range(-PI, PI)], ['sheet', r.range(-.3, .3), .0012, r.range(-.3, .3), r.range(-PI, PI)]],
    make(k, { shape, r }) {
      const cover = k.of('vinyl', 0xffffff, { tint: 1, wear: 1.5, grime: .7 }), steel = k.of('chrome', 0xaeb0ae, { grime: .5 }), inner = k.of('card', 0x9a948a, { grime: .5 }), paper = k.of('paper', PAPER, { grime: .35, wear: 0 });
      const L = .318, D = .285, T = .076, t = .0028;
      // a shut one: the two boards, the spine that joins them, the paper on its rings between, and what is on the spine
      const shut = (cover) => {
        k.box(cover, [.0004, t / 2, 0], [D - .001, t, L], { r: .0012, corner: .006 });
        k.box(cover, [.0005, T - t / 2 - .004, 0], [D - .002, t, L], { r: .0012, corner: .006, turn: [0, 0, -.022] });
        k.box(cover, [-D / 2 + .001, T / 2 - .0018, 0], [t + .001, T - .004, L - .0006], { r: .0014 });
        // the pages: a few gatherings, none quite with the others
        let y = t + .003;
        for (let i = 0; i < 4; i++) { const h = [.014, .019, .012, .011][i]; k.box(paper, [-.004 + r.range(-.004, .006), y + h / 2, r.range(-.003, .003)], [D - .04 - r.range(0, .008), h, L - .022], { r: .0006 }); y += h + .0004; }
        k.box(k.of('paper', i2(r), { grime: .4, wear: 0 }), [.015, y + .0008, .03], [D - .03, .0012, .2], { r: 0 });
        // the hole for a finger, its ring of metal, and the label in its pocket
        k.at([-D / 2 - .0013, T / 2 - .002, .1], [0, 0, PI / 2], () => { k.lathe(steel, [[.0125, -.0004], [.0165, -.0002, .0005], [.0158, .0018, .0008], [.0125, .0012]]); k.drum(k.of('dark', 0x0c0c0c), [0, -.0008, 0], .023, .0012, { r: 0 }); });
        k.at([-D / 2 - .0013, T / 2 - .002, -.035], [-PI / 2], () => { k.box(k.of('clearplastic', 0xa8b0b0), [0, 0, .0004], [.164, .048, .0008], { r: 0 }); k.box(paper, [0, 0, .0015], [.156, .04, .0006], { r: 0 }); k.print([0, 0, .002], [.14, .032], PRINTS.handwriting, { paper: PAPER }); });
        k.near(1, () => { for (const s of pair) k.box(steel, [-.02, .0036, s * (L / 2 - .001)], [D - .08, .0016, .004], { r: .0004 }); });
      };
      const i2 = (r) => [0xd9cfa6, 0xc4d0cc, 0xe0b8ae, PAPER][r.int(0, 3)];
      if (shape === 0) shut(cover);
      else if (shape === 2) { shut(cover); k.at([r.range(-.015, .02), T - .0005, r.range(-.02, .02)], [r.range(.12, .5) * (r() < .5 ? -1 : 1)], () => shut(k.of('vinyl', 0xffffff, { tint: 2, wear: 1.5, grime: .7 }))); }
      else {
        // open: the boards flat to either side of the spine
        for (const s of pair) k.box(cover, [s * (T / 2 + (D - .006) / 2), t / 2, 0], [D - .006, t, L], { r: .0012, corner: .006 });
        k.box(cover, [0, t / 2 + .0002, 0], [T - .0016, t, L - .0006], { r: .0012 });
        for (const s of pair) k.box(inner, [s * (T / 2 - .0001), .0022, 0], [.0024, .0014, L - .006], { r: .0004 });
        // the mechanism on the back board: a plate, two rings, the lever
        const x0 = T / 2 + .03;
        k.box(steel, [x0, t + .0032, 0], [.03, .0064, .26], { r: .002 });
        k.near(1, () => { for (const s of pair) k.drum(steel, [x0, t + .006, s * .11], .009, .003); k.tube(steel, [[x0, t + .006, .13], [x0 - .012, t + .03, .146, .01], [x0 - .028, t + .033, .15]], .005); });
        for (const s of pair) k.tube(steel, Array.from({ length: 13 }, (_, i) => { const a = -.25 + (PI + .5) * i / 12; return [x0 - .019 + .019 * Math.cos(a), t + .006 + .03 * Math.sin(a), s * .04]; }), .0042);
        // what is still on them, and what has turned over to the other side
        const flap = (x1, x2, y0, y1, which, dz, sag) => sheetPage(k, (u, v) => { const a = u; return [x1 + (x2 - x1) * a, y0 + (y1 - y0) * a + sag * Math.sin(PI * a) * (1 - .4 * a), (v - .5) * .297 + dz]; }, which);
        k.box(paper, [x0 + .098, t + .0055, 0], [.196, .0096, .292], { r: .0006 });
        flap(x0 - .002, x0 + .196, t + .024, t + .0103, PRINTS.table, .002, .008);
        k.box(paper, [-x0 - .068, t + .0029, -.004], [.19, .0044, .292], { r: .0006, turn: [.012] });
        flap(x0 - .036, -x0 - .165, t + .03, t + .0052, PRINTS.letter, -.004, .012);
        flap(x0 - .004, x0 + .15, t + .034, t + .0175, PRINTS.form, -.01, .018);
      }
    },
  },

  // A loose sheet. 0: a letter, one corner curled up; 1: a form folded in three once, and opened, that somebody stood a mug on
  sheet: {
    size: [-.125, 0, -.17, .125, .045, .17], shapes: 2,
    make(k, { shape, r }) {
      const y = .0004 + shape * .0009, which = shape ? PRINTS.form : PRINTS.letter, paper = shape ? 0xe4e0d4 : PAPER;
      const lift = [
        (u, v) => y + .034 * Math.max(0, u + v - 1.35) ** 1.6 * 2.6 + .002 * Math.sin(u * 3.1) * v,
        (u, v) => y + .016 * Math.max(0, 1 - Math.abs(v - .34) * 3.6) + .009 * Math.max(0, v - .66) * 3 + .003 * Math.max(0, .2 - v) * 5,
      ][shape];
      sheetOf(k, .21, .297, which, { lift, paper });
      if (shape) k.near(1, () => { const ring = k.of('paper', 0xb59a70, { wear: 0 }); for (let i = 0; i < 22; i++) { if (i > 17) continue; const a = i / 22 * 2 * PI, u = .68 + .19 * Math.cos(a), v = .7 + .135 * Math.sin(a); k.box(ring, [(u - .5) * .21, lift(u, v) + .0006, (v - .5) * .297], [.011, .0001, .0026], { r: 0, turn: [-a - PI / 2] }); } });
    },
  },
};

// a sheet that is printed on, lying along P, and its blank back
function sheetPage(k, P, which) {
  const n = [8, 5, 3, 2][k.lod], m = [3, 2, 1, 1][k.lod], paper = k.of('paper', PAPER, { grime: .25, wear: 0 });
  const flip = P(1, .5)[0] < P(0, .5)[0];   // (turned over to the other side: its back is uppermost)
  k.grid(paper, n, m, (i, j) => { const p = P(flip ? i / n : 1 - i / n, j / m); return [p[0], p[1] - .0002, p[2]]; });
  if (k.lod < 3) k.page(k.of('print', PAPER), n, m, (u, v) => P(flip ? 1 - u : u, 1 - v), which);
}
