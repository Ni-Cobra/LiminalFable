// Crafted props (docs/models.md): what furnishes a room of the offices besides its desks. About 1985 to 1997.
import { PRINTS } from './finishes.js';
import { poly, rect, circle } from './kit.js';

const PI = Math.PI, pair = [-1, 1];
const BLACK = 0x35363a, PAPER = 0xe9e5d8, CHROME = 0xb6b8b9;

// smooth noise, 0..1, for what is stained or faded
const hash = (a, b, s) => { const q = Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453; return q - Math.floor(q); };
const noise = (x, y, s) => { const a = Math.floor(x), b = Math.floor(y); let f = x - a, g = y - b; f *= f * (3 - 2 * f); g *= g * (3 - 2 * g); const p = hash(a, b, s), q = hash(a + 1, b, s), r = hash(a, b + 1, s), t = hash(a + 1, b + 1, s); return p + (q - p) * f + (r - p) * g + (p - q - r + t) * f * g; };
const fbm = (x, y, s) => .55 * noise(x, y, s) + .3 * noise(x * 2.3, y * 2.3, s + 1) + .15 * noise(x * 5.1, y * 5.1, s + 2);
const step = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const rgb = (c) => [c >> 16, c >> 8 & 255, c & 255];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// ------------------------------------------------------------------------------------------------ partitions
// One office screen, `w` wide and `h` high to its top: cloth over a board in a frame of aluminium, rounded at its upper corners, on a flat foot
function screen(k, r, w, h, shape) {
  const alu = k.of('brushed', 0xa6a7a3, { grime: .6, wear: 1.2 }), cloth = k.of('weave', 0xffffff, { tint: 1, grime: .7 }), dark = k.of('plastic', 0x3a3b3c);
  const y0 = .085, t = .034, R = .05, W = w / 2 - .011;
  // the frame: up one side, round the corner, along the top and down; and a rail along the foot
  k.tube(alu, [[-W, y0, 0], [-W, h - .011, 0, R], [W, h - .011, 0, R], [W, y0, 0]], .022, { section: [.022, t, .007], up: [0, 0, 1] });
  k.tube(alu, [[-W, y0, 0], [W, y0, 0]], .022, { section: [.022, t, .007], up: [0, 0, 1] });
  k.extrude(cloth, poly(k, [[W - .008, h - .02, R - .008], [-W + .008, h - .02, R - .008], [-W + .008, y0 + .008, .004], [W - .008, y0 + .008, .004]]), t - .008, { r: .003 });
  k.near(1, () => { for (const s of pair) for (const z of pair) k.box(k.of('dark', 0x14120f), [s * (W - .012), (h + y0) / 2, z * (t / 2 - .0035)], [.003, h - y0 - .12, .001], { r: 0 }); });
  // the feet, across it, on two glides each, and the stubs it stands on
  for (const s of pair) k.box(dark, [s * (W - .09), y0 - .045, 0], [.03, .07, .026], { r: .003 });
  for (const s of pair) {
    k.box(k.of('powder', 0x56565a, { wear: 1.5 }), [s * (W - .09), .016, 0], [.056, .012, .34], { r: .003, corner: .025 });
    k.near(1, () => { for (const z of pair) k.drum(dark, [s * (W - .09), 0, z * .14], .036, .011, { r: .002 }); });
  }
  if (shape === 1) {
    // what was pinned to it and never taken down
    const z = t / 2 - .002;
    const notes = [[-.09, h - .24, .15, .2, PRINTS.letter, PAPER], [.085, h - .3, .12, .16, PRINTS.table, 0xd9cfa6], [-.05, h - .5, .1, .07, PRINTS.handwriting, 0xc9d8cc], [.11, h - .55, .09, .12, PRINTS.notice, 0xe0c6bc]];
    for (const [x, y, nw, nh, which, paper] of notes) {
      const a = r.range(-.09, .09), pin = r.pick([0xa33a2c, 0x2c5a8a, 0xd0b030, 0xd8d6cc]), sag = r.range(.002, .012);
      k.at([x, y, z], [0, 0, a], () => {
        const n = [4, 2, 1, 1][k.lod], P = (u, v) => [(u - .5) * nw, (v - .5) * nh, .0012 + sag * (1 - v) * (1 - v)];
        k.grid(k.of('paper', paper, { grime: .3, wear: 0 }), n, n, (i, j) => P(i / n, j / n));
        if (k.lod < 3) k.page(k.of('print', paper), n, n, (u, v) => { const p = P(u, v); return [p[0], p[1], p[2] + .0008]; }, which);
        k.near(1, () => k.drum(k.of('gloss', pin), [0, nh / 2 - .012, .0014], .011, .009, { r: .003, turn: [0, PI / 2] }));
      });
    }
  }
}

// ------------------------------------------------------------------------------------------------ upholstery
// A reception sofa, `w` wide, its seat `h` high: a frame upholstered all round, round arms, loose cushions that have been sat on, turned feet
function sofa(k, r, w, h, shape) {
  const cloth = k.of('weave', 0xffffff, { tint: 1, grime: .7, wear: 1.1 }), wood = k.of('varnish', 0x5c3f2a, { wear: 1.6, grime: .6 }), welt = k.of('weave', 0xffffff, { tint: 1, grime: .5, wear: 1.8 }), dark = k.of('dark', 0x17120e);
  const n = w > 2.2 ? 3 : 2, aw = .19, D = .9, seat = h + .002, inner = w - 2 * aw - .03, p = inner / n, z0 = -D / 2;
  // feet
  for (const s of pair) for (const t of pair) k.lathe(wood, [[0, 0], [.024, 0, .003], [.03, .02, .006], [.022, .055, .004], [.034, .082, .003], [0, .085]], { at: [s * (w / 2 - .1), 0, t * (D / 2 - .09)] });
  // the frame: a deep rail all round, the back, and the arms
  k.box(cloth, [0, .18, -.005], [w - .045, .2, D - .02], { r: .016, corner: .04 });
  k.box(dark, [0, .077, 0], [w - .08, .003, D - .08], { r: 0 });
  k.tube(welt, [[-w / 2 + .048, .277, z0 + .045, .04], [-w / 2 + .048, .277, D / 2 - .042, .04], [w / 2 - .048, .277, D / 2 - .042, .04], [w / 2 - .048, .277, z0 + .045, .04]], .012, { closed: true, ends: false });
  k.at([0, .5, z0 + .12], [0, -.11], () => k.box(cloth, [0, 0, 0], [w - 2 * aw + .06, .7, .17], { r: .045, corner: .06, up: 'z' }));
  for (const s of pair) {
    const x = s * (w / 2 - aw / 2 - .006);
    k.box(cloth, [x, .325, -.01], [aw - .025, .3, D - .06], { r: .018, corner: .03 });
    // the roll along the top of the arm, fatter than what holds it, its ends buttoned
    k.tube(cloth, [[x + s * .006, .49, z0 + .05], [x + s * .006, .49, D / 2 - .035]], aw);
    k.near(0, () => { k.lathe(welt, [[0, .008], [.017, .006, .004], [.022, 0, .002], [.012, -.004]], { at: [x + s * .006, .49, D / 2 - .035], turn: [0, PI / 2] }); k.tube(welt, Array.from({ length: 20 }, (_, i) => [x + s * .006 + Math.cos(i / 20 * 2 * PI) * (aw / 2 - .012), .49 + Math.sin(i / 20 * 2 * PI) * (aw / 2 - .012), D / 2 - .0355]), .008, { closed: true, ends: false }); });
  }
  // the cushions, seat and back
  const sat = r.int(0, n - 1);
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * p, deep = i === sat ? .035 : .018;
    // (from across a hall a slab will do; it asks `r` for one number, as the cushion does)
    if (!k.lod) k.cushion(cloth, [x, seat - .083, .11], [p - .012, .15, .64], { corner: .06, edge: 4.2, crown: .012, dents: [[0, .03, .2, deep]] });
    else { r(); k.box(cloth, [x, seat - .083, .11], [p - .012, .15, .64], { r: .035, corner: .06 }); }
    k.near(1, () => k.tube(welt, [[x - p / 2 + .016, seat - .022, .11 + .32 - .075], [x - p / 2 + .045, seat - .019, .11 + .32 - .008, .03], [x + p / 2 - .045, seat - .019, .11 + .32 - .008, .03], [x + p / 2 - .016, seat - .022, .11 + .32 - .075]], .008, { ends: false }));
    const slump = r.range(0, .03), skew = r.range(-.03, .03);
    k.at([x + r.range(-.006, .006), seat - .005, z0 + .27], [skew, -.2], () => k.loft(cloth, [{ y: 0, w: p - .07, d: .09, corner: .044 }, { y: .035, w: p - .026, d: .15, corner: .07 }, { y: .16, w: p - .014, d: .18 - deep, corner: .085, z: -slump * .4 }, { y: .31, w: p - .022, d: .18, corner: .085, z: -slump }, { y: .4, w: p - .045, d: .13, corner: .065, z: -slump }, { y: .428, w: p - .11, d: .05, corner: .024, z: -slump }], { smooth: true }));
  }
  if (shape === 1) {
    const s = r.pick(pair), c = k.of('weave', 0xffffff, { tint: 2, grime: .5 });
    k.at([s * (w / 2 - aw - .2), seat + .155, -.05], [-s * .42, -.38, s * .22], () => k.cushion(c, [0, 0, 0], [.36, .12, .36], { corner: .05, edge: 1.9, crown: .03, under: .03, piping: k.lod ? null : k.of('weave', 0xffffff, { tint: 2, wear: 1.8 }), pipe: .007, turn: [0, PI / 2] }));
  }
}

export const ROOMS = {
  // A row of office screens pushed together in a zigzag and left there
  partitions: {
    size: [2.02, 1.56, .46],
    split(r, { w }) {
      const n = 4, out = [], pitch = (w - .12) / n, pinned = r.int(0, n - 1);
      for (let i = 0; i < n; i++) out.push([(i - (n - 1) / 2) * pitch, 0, (i & 1 ? .38 : -.38) + r.range(-.02, .02), i === pinned ? 1 : 0, .5, .5, 1.5]);
      return out;
    },
    shapes: 2, dress: (r) => [r.pick([0x6b7a86, 0x8a7a5c, 0x6c7a68, 0x7c5c54, 0x6d6a72])],
    // (1: with papers pinned to it)
    make(k, { shape, r }) { screen(k, r, .5, 1.5, shape); },
  },

  // A board on a stand with castors, 1.8 m of white enamel in an aluminium frame, wiped many times and never clean again
  whiteboard: {
    size: [2.02, 1.9, .52], shapes: 2,
    make(k, { shape, r }) {
      const alu = k.of('brushed', 0xb2b4b2, { grime: .5 }), corner = k.of('plastic', 0x55565a), steel = k.of('powder', 0x8f918d, { wear: 1.4, grime: .5 }), black = k.of('plastic', BLACK), rubber = k.of('rubber', 0x2c2d30);
      const W = 1.8, H = 1.1, y0 = .68, cy = y0 + H / 2;
      // the writing side: white, with the grey of everything that was wiped off it
      const n = [36, 20, 10, 3][k.lod], m = [22, 12, 6, 2][k.lod], seed = r.range(0, 9), swipes = Array.from({ length: 9 }, () => [r.range(-.42, .42) * W, r.range(-.36, .36) * H, r.range(.12, .34), r.range(.03, .09), r.range(-.5, .5), r.range(.04, .12)]);
      const white = k.of('enamel', 0xcdd1cb, { wear: 0, grime: .15, gloss: .2 });
      k.grid(white, n, m, (i, j) => [(i / n - .5) * W, y0 + j / m * H, .008], {
        tint: (i, j) => {
          const x = (i / n - .5) * W, y = (j / m - .5) * H; let dim = .06 * step(.45, .8, fbm(x * 3, y * 3, seed));
          for (const [a, b, l, q, t, s] of swipes) { const c = Math.cos(t), d = Math.sin(t), u = (x - a) * c + (y - b) * d, v = (y - b) * c - (x - a) * d; dim += s * Math.exp(-((u / l) ** 4) - (v / q) ** 2) * (.6 + .8 * noise(u * 30, v * 70, seed)); }
          return [1 - dim, 1 - dim * .96, 1 - dim * .9];
        },
      });
      // what is left of a diagram: boxes, arrows, a line underlined, in pens that were running dry
      const spare = Array.from({ length: 200 }, () => r()); let used = 0; const jit = (a, b) => a + (b - a) * spare[used++ % 200];
      k.near(2, () => {
        const blue = k.of('gloss', 0x7d90b4, { wear: 0, grime: .2 }), red = k.of('gloss', 0xb89088, { wear: 0, grime: .2 });
        const line = (f, pts) => k.tube(f, pts.map(([x, y]) => [x + jit(-.008, .008), y + jit(-.008, .008), .0092]), .0042, { ends: false, section: [.0045, .001, .0004], up: [0, 0, 1] });
        const box = (x, y, a, b) => line(blue, [[x, y], [x + a, y], [x + a, y + b], [x, y + b], [x, y - .006]]);
        const bx = -.72 + jit(0, .1), by = cy - .06;
        box(bx, by, .22, .13); box(bx + .4, by + .16, .2, .11); box(bx + .42, by - .2, .2, .12);
        line(blue, [[bx + .23, by + .07], [bx + .39, by + .2]]); line(blue, [[bx + .34, by + .2], [bx + .39, by + .2], [bx + .37, by + .15]]);
        line(blue, [[bx + .23, by + .05], [bx + .41, by - .13]]); line(blue, [[bx + .36, by - .12], [bx + .41, by - .13], [bx + .39, by - .08]]);
        for (let i = 0; i < 4; i++) { const y = cy + .34 - i * .075, x = .18 + jit(0, .05); let u = x; const e = x + jit(.24, .5), pts = []; for (let q = 0; u < e; q++) { pts.push([u, y + (q & 1 ? .014 : -.008)]); u += jit(.014, .03); } if (i < 3) line(i ? blue : red, pts); }
        line(red, [[.18, cy + .385], [.62, cy + .392]]);
      });
      // the back, the frame round it all, its corners
      k.box(k.of('powder', 0x8a8d8c, { grime: .6 }), [0, cy, -.006], [W - .004, H - .004, .018], { r: .001 });
      for (const s of pair) { k.box(alu, [0, cy + s * (H / 2 + .011), .001], [W - .02, .026, .034], { r: .004 }); k.box(alu, [s * (W / 2 + .011), cy, .001], [.026, H - .02, .034], { r: .004 }); }
      for (const s of pair) for (const t of pair) k.box(corner, [s * (W / 2 + .009), cy + t * (H / 2 + .009), .001], [.038, .038, .04], { r: .008, up: 'z', corner: .016 });
      // the tray, the pens in it with their caps, the felt
      k.side([0, y0 - .03, .04], () => k.sheet(alu, [[-.022, .004, .002], [.034, .004, .006], [.043, .022, .004]], W - .16, .0026, { r: .004 }));
      for (const s of pair) k.box(corner, [s * (W / 2 - .078), y0 - .018, .058], [.008, .034, .072], { r: .003 });
      let x = r.range(-.5, -.2);
      for (let i = r.int(2, 4); i > 0; i--) {
        const c = k.of('gloss', r.pick([0x2a3f74, 0x2a3f74, 0x8f2c26, 0x2c5e40, 0x1f2022])), a = r.range(-.08, .08), z = .058 + r.range(-.008, .01);
        k.at([x, y0 - .016, z], [a], () => { k.tube(k.of('plastic', 0xd8d8d2), [[-.055, 0, 0], [.04, 0, 0]], .02); k.tube(c, [[.038, 0, 0], [.072, 0, 0]], .022); k.tube(c, [[-.066, 0, 0], [-.052, 0, 0]], .0195); });
        x += r.range(.17, .3);
      }
      if (shape === 0) k.at([.45, y0 - .016, .06], [r.range(-.2, .2)], () => { k.box(black, [0, .011, 0], [.13, .018, .048], { r: .007 }); k.box(k.of('felt', 0x6e6c66, { grime: .9 }), [0, -.002, 0], [.126, .012, .045], { r: .002 }); });
      // the stand: two uprights of square tube on feet with castors, a rail between, a knob each side that holds the board
      for (const s of pair) {
        const u = s * (W / 2 + .048);
        k.tube(steel, [[u, .085, 0], [u, cy + .08, 0]], .034, { section: [.034, .034, .005] });
        k.tube(black, [[u, cy + .07, 0], [u, cy + .09, 0]], .038, { section: [.038, .038, .007] });
        k.tube(steel, [[u, .084, -.22], [u, .084, .22]], .036, { section: [.036, .034, .006], up: [0, 1, 0] });
        for (const t of pair) { k.box(black, [u, .084, t * .222], [.04, .038, .012], { r: .003 }); k.castor({ tyre: rubber, hub: black, fork: black, stem: steel }, [u, .068, t * .195], .055, { twin: false, yaw: r.range(-PI, PI) }); }
        k.drum(black, [s * (W / 2 + .02), cy, 0], .016, .03, { turn: [0, 0, -s * PI / 2] });
        k.lathe(black, [[.012, 0], [.028, .004, .006], [.028, .02, .006], [0, .022]], { at: [s * (W / 2 + .062), cy, 0], turn: [0, 0, -s * PI / 2] });
      }
      k.tube(steel, [[-W / 2 - .048, .35, 0], [W / 2 + .048, .35, 0]], .028);
    },
  },

  sofa: {
    size: (w, d, h) => [w + .02, h + .66, .98], sized: true, shapes: 2,
    dress: (r) => [r.pick([0x74524c, 0x55706c, 0x55546c, 0x8a7660, 0x6a6a52, 0x7a7670]), r.pick([0xa8946c, 0x8a5a48, 0x6c7a80])],
    make(k, { shape, w, h, r }) { sofa(k, r, w, h, shape); },
  },

  // One that is still there: a moulded frame, a card mount, a view that has lost its colour, behind glass. 0, 1: hung more or less straight; 2: slipped on its wire
  // (three sizes and no more: every other size would be a model of its own, with a draw call of its own)
  picture: {
    size: [-.68, -.14, -.25, .68, .92, -.17], shapes: 3,
    dress: (r) => [r.pick([0x5a4028, 0x3f2c1c, 0x9a7c42, 0x6e6a62])],
    make(k, { shape, r }) {
      const [W, h] = [[.9, .62], [1.24, .74], [.66, .52]][shape], d = .5, frame = k.of('varnish', 0xffffff, { tint: 1, wear: 1.8, grime: .6 }), slip = k.of('brass', 0x9c8450, { grime: .6 }), z = -d / 2;
      const tilt = (shape === 2 ? .12 : .022) * (r() < .5 ? -1 : 1) * r.range(.6, 1.2), kind = shape, seed = r.range(0, 9), F = Math.min(.055, h * .11), MW = W - 2 * F, MH = h - 2 * F, mount = Math.min(.08, h * .13), PW = MW - 2 * mount, PH = MH - 2 * mount;
      // the wire and the nail it hangs from
      k.tube(k.of('zinc', 0x77776e), [[-W * .3, h - F - .01, z + .008], [0, h + .045, z + .008], [W * .3, h - F - .01, z + .008]], .0026);
      k.drum(k.of('zinc', 0x5c5a52), [0, h + .045, z], .007, .016, { turn: [0, PI / 2] });
      k.at([0, h / 2, z + .012], [0, 0, tilt], () => {
        // four lengths of moulding, mitred: a broad back, a bead on it, a bright slip inside
        const side = (len, other, turn, f, depth, at, wide, inset) => k.at([0, 0, 0], [0, 0, turn], () => {
          const a = len / 2 - inset, b = other / 2 - inset;
          k.at([0, 0, at], [0], () => k.extrude(f, poly(k, [[a, b], [-a, b], [-a + wide, b - wide], [a - wide, b - wide]]), depth, { r: .0045, grain: 'x' }));
        });
        for (let i = 0; i < 4; i++) {
          const len = i & 1 ? h : W, other = i & 1 ? W : h, turn = i * PI / 2;
          side(len, other, turn, frame, .026, .004, F, 0);
          side(len, other, turn, frame, .012, .021, F * .42, .002);
          side(len, other, turn, slip, .01, .019, .009, F - .006);
        }
        k.box(k.of('card', 0x8c7450), [0, 0, -.009], [W - F, h - F, .004], { r: 0 });
        k.box(k.of('paper', 0xd8d2bc, { grime: .5, wear: 0 }), [0, 0, .0004], [MW + .01, MH + .01, .004], { r: 0 });
        k.box(k.of('paper', 0xaaa28c, { grime: .2, wear: 0 }), [0, 0, .003], [PW + .012, PH + .012, .0012], { r: 0 });
        // the view: a sky, far hills, and whatever is under them; all of it faded to one another
        const n = [56, 28, 12, 4][k.lod], m = [36, 18, 8, 3][k.lod];
        const sky = [rgb(0x9fa8a4), rgb(0x8f9ca4), rgb(0xb4a48a)][kind], low = [rgb(0x6c6e4e), rgb(0x5a7078), rgb(0x8a7650)][kind], far = [rgb(0x74807a), rgb(0x66747a), rgb(0x8a7c6a)][kind], dark = [rgb(0x45492f), rgb(0x3c4438), rgb(0x55442e)][kind], paint = rgb(0x808080);
        const colour = (u, v) => {
          const x = u * PW / PH, ridge = .5 + .17 * fbm(x * 1.7, 3, seed) - (kind === 1 ? .04 : .06), near = .3 + .2 * fbm(x * 2.6, 7, seed + 4);
          let c = mix(sky, rgb(0xc4bfa8), step(.95, .5, v) * .8 + .2 * fbm(x * 3, v * 9, seed));
          c = mix(c, rgb(0xd0ccbc), step(.52, .75, fbm(x * 2.2, v * 6, seed + 2)) * step(.55, .8, v));
          if (v < ridge) c = mix(far, sky, step(ridge - .12, ridge, v) * .35);
          if (v < near) c = mix(low, far, step(near - .18, near, v) * .45);
          if (kind === 1 && v < .3) c = mix(c, rgb(0x8fa0a0), .6 * step(.45, .75, noise(x * 5, v * 70, seed)));
          // a clump of trees at one side
          const tx = x - (kind === 2 ? .3 : PW / PH - .32), ty = v - .36, lumps = fbm(x * 9, v * 9, seed + 7);
          if (tx * tx * 6 + ty * ty * 14 < .55 + lumps * .7 && v > .12) c = mix(dark, low, .4 * lumps);
          if (v < .1 + .06 * fbm(x * 7, 1, seed + 9)) c = mix(dark, low, .35);
          c = mix(c, [c[0] * .92, c[1] * .92, c[2] * .92], noise(x * 34, v * 34, seed + 11));
          return c.map((q) => q / 128);
        };
        k.grid(k.of('paper', 0x808080, { wear: 0, grime: .2 }), n, m, (i, j) => [(i / n - .5) * PW, (j / m - .5) * PH, .0046], { tint: (i, j) => colour(i / n, j / m) });
        k.box(k.of('glass', 0xc4d0cc, { grime: .6 }), [0, 0, .013], [MW + .004, MH + .004, .0012], { r: 0 });
      });
    },
  },

  // A pot plant that nobody has watered. 0: what was a rubber plant; 1: a palm, its fronds hanging
  deadplant: {
    size: [.74, 1.2, .74], shapes: 2, dress: (r) => [r.pick([0x8c5a42, 0x6e6a62, 0xb4ae9e, 0x57514a])],
    make(k, { shape, r }) {
      const pot = k.of('melamine', 0xffffff, { tint: 1, grime: .9, wear: 1.4 }), soil = k.of('foam', 0x3a2c1e, { grime: .9 }), stem = k.of('wood', 0x6a5236, { grime: .8 });
      // saucer, pot with its rim, soil gone hard and cracked away from the sides
      k.lathe(pot, [[0, .002], [.13, .002], [.135, 0, .002], [.152, .004, .004], [.166, .028, .004], [.158, .031, .003], [.146, .012], [0, .01]]);
      k.lathe(pot, [[0, .012], [.108, .012, .003], [.116, .02, .006], [.152, .262, .002], [.166, .264, .003], [.167, .298, .004], [.156, .304, .004], [.146, .296], [.14, .24], [0, .235]]);
      const n = [20, 12, 8, 5][k.lod], rings = [5, 3, 2, 1][k.lod], seed = r.range(0, 9);
      k.grid(soil, n, rings, (i, j) => { const a = i / n * 2 * PI, q = .138 * (1 - j / rings); return [Math.sin(a) * q, .262 + (j ? .022 * noise(Math.sin(a) * q * 40, Math.cos(a) * q * 40, seed) : -.012), Math.cos(a) * q]; }, { wrap: true, tint: (i, j) => .75 + .5 * noise(i * 1.3, j * 1.7, seed) });
      // a leaf: from its stalk out along `len`, `wide` at its widest, folded along the rib, curled; yaw, pitch: which way it hangs
      const leaf = (at, yaw, pitch, len, wide, curl, colour) => {
        const f = k.of('leaf', colour, { grime: .8, wear: 0 }), m = [4, 3, 2, 1][k.lod], q = [2, 2, 1, 1][k.lod];
        k.at(at, [yaw, pitch], () => {
          const P = (u, v, back) => {
            const t = v, half = wide / 2 * Math.sin(PI * Math.min(.96, .08 + t * .9)) ** .8, s = (u - .5) * 2, bend = curl * t * t;
            return [s * half * (1 - .25 * Math.abs(s) * t), Math.abs(s) * half * .5 - bend * len * .5 + .006 * Math.sin(t * 17 + s * 5) * t - back, t * len * (1 - .12 * curl * t)];
          };
          const tint = (i, j) => .8 + .4 * noise(i * .9 + at[0] * 40, j * .7 + at[1] * 40, seed + 3);
          k.grid(f, q, m, (i, j) => P(1 - i / q, j / m, 0), { tint });
          k.grid(f, q, m, (i, j) => P(i / q, j / m, .0012), { tint: (i, j) => tint(q - i, j) * .72 });
        });
      };
      const browns = [0x8c6e32, 0x74501f, 0x9a8440, 0x6a4a24, 0x7c6a34];
      // a stem through three points, bowed: where it is at t (0..1), and the tube along it
      const bowed = (a, b, c) => (t) => a.map((v, i) => (1 - t) * (1 - t) * v + 2 * t * (1 - t) * b[i] + t * t * c[i]);
      const along = (at, d, size) => k.tube(stem, Array.from({ length: [9, 6, 4, 3][k.lod] }, (_, i) => at(i / ([9, 6, 4, 3][k.lod] - 1))), d, { size });
      if (!shape) {
        for (let s = r.int(3, 4); s > 0; s--) {
          const a = r.range(-PI, PI), H = r.range(.42, .86), out = r.range(.04, .16), x = Math.sin(a) * out, z = Math.cos(a) * out;
          const top = [x * 1.5 + r.range(-.04, .04), .27 + H, z * 1.5 + r.range(-.04, .04)], mid = [x * .5 + r.range(-.03, .03), .27 + H * .55, z * .5 + r.range(-.03, .03)];
          const way = bowed([x * .25, .25, z * .25], mid, top);
          along(way, .016, (t) => 1.05 - .6 * t);
          for (let j = r.int(3, 6); j > 0; j--) {
            const p = way(r.range(.15, 1));
            const yaw = r.range(-PI, PI), hang = r.range(.5, 1.45);
            leaf(p, yaw, hang, r.range(.11, .2), r.range(.055, .1), r.range(.2, .9), r.pick(browns));
          }
          leaf(top, a, .4, .1, .045, .6, r.pick(browns));
        }
      } else {
        k.tube(stem, [[0, .25, 0], [.02, .4, -.01, .05], [.01, .56, .01]], .05, { size: (t) => 1 - .35 * t });
        k.near(1, () => { for (let i = 0; i < 7; i++) k.lathe(stem, [[.0245 - i * .0012, 0], [.028 - i * .0012, .006, .002], [.022 - i * .0012, .016]], { at: [.004 + .002 * i, .27 + i * .04, 0] }); });
        for (let s = 0; s < 8; s++) {
          const a = s / 8 * 2 * PI + r.range(-.3, .3), rise = r.range(.05, .42), reach = r.range(.16, .28), fall = r.range(-.05, .26);
          const way = bowed([.01, .55, .01], [Math.sin(a) * reach * .5, .55 + rise * 1.6, Math.cos(a) * reach * .5], [Math.sin(a) * reach, .55 + rise - fall, Math.cos(a) * reach]);
          along(way, .0075, (t) => 1 - .7 * t);
          for (let j = 1; j <= 6; j++) {
            const t = .3 + j * .115, p = way(t);
            const c = r.pick(browns), len = r.range(.07, .13), hang = r.range(.7, 1.4);
            for (const side of pair) leaf(p, a + side * .9, hang, len * (1.1 - .4 * t), .022, .5, c);
          }
        }
      }
      // what has come off it
      for (let i = r.int(5, 11); i > 0; i--) { const a = r.range(-PI, PI), q = r.range(.17, .3), yaw = r.range(-PI, PI); leaf([Math.sin(a) * q, .003, Math.cos(a) * q], yaw, .02, r.range(.06, .11), r.range(.03, .055), r.range(-.15, -.05), r.pick(browns)); }
    },
  },

  // A stand of turned beech with double hooks. 0: a hat on it and an umbrella in its ring; 1: somebody's mackintosh still on it
  coatstand: {
    size: [.64, 1.83, .64], shapes: 2, dress: (r) => [r.pick([0x634331, 0x2f2a27, 0x8a6244]), r.pick([0x8a7a58, 0x3a4050, 0x5a4a3a, 0x40443a])],
    make(k, { shape, r }) {
      const wood = k.of('varnish', 0xffffff, { tint: 1, wear: 1.8, grime: .5 }), iron = k.of('powder', 0x2e2e30, { wear: 1.6 }), brass = k.of('brass', 0x9c8450, { grime: .6 });
      // four legs bent out from the column, on brass shoes
      k.ring(4, () => {
        k.tube(wood, [[0, .34, .016], [0, .28, .07, .06], [0, .1, .14, .08], [0, .02, .24]], .034, { section: [.028, .038, .012], up: [1, 0, 0] });
        k.lathe(brass, [[0, 0], [.018, 0, .002], [.022, .01, .006], [.017, .028, .004], [0, .03]], { at: [0, 0, .242] });
      }, .4);
      // the column, turned
      k.lathe(wood, [[0, .2], [.018, .205, .006], [.03, .24, .008], [.02, .27, .004], [.027, .285, .004], [.027, .34, .006], [.033, .36, .006], [.022, .385, .006], [.022, 1.02], [.026, 1.04, .006], [.022, 1.06], [.019, 1.55], [.027, 1.57, .006], [.02, 1.6, .004], [.024, 1.66, .006], [.024, 1.7, .004], [.012, 1.715, .004], [.03, 1.745, .02], [0, 1.775, .016]]);
      // double hooks: a long one that goes up, a short one under it, each with its knob
      k.ring(4, () => {
        k.tube(wood, [[0, 1.6, .016], [0, 1.585, .11, .06], [0, 1.7, .17]], .022, { size: (t) => 1.1 - .4 * t });
        k.near(2, () => k.lathe(wood, [[0, -.02], [.017, -.012, .008], [.018, .006, .008], [0, .018]], { at: [0, 1.708, .172] }));
        k.near(2, () => k.tube(wood, [[0, 1.55, .016], [0, 1.49, .075, .03], [0, 1.53, .105]], .017));
        k.near(2, () => k.lathe(wood, [[0, -.013], [.012, -.007, .006], [.012, .006, .006], [0, .012]], { at: [0, 1.536, .108] }));
      }, .1);
      if (shape === 0) {
        // the ring umbrellas lean in, and the tray under it
        k.tube(iron, Array.from({ length: 24 }, (_, i) => [Math.sin(i / 24 * 2 * PI) * .15, .76, Math.cos(i / 24 * 2 * PI) * .15]), .01, { closed: true, ends: false });
        k.ring(3, () => k.tube(iron, [[0, .76, .022], [0, .76, .148]], .008), .9);
        const a = r.range(-PI, PI), cloth = k.of('canvas', 0x2a2c34, { grime: .6 });
        k.at([Math.sin(a) * .17, 0, Math.cos(a) * .17], [a], () => k.at([0, 0, 0], [0, -.13], () => {
          k.lathe(k.of('brushed', CHROME), [[0, 0], [.006, .004, .002], [.006, .08], [0, .082]]);
          k.lathe(cloth, [[0, .075], [.013, .085, .006], [.04, .3, .05], [.038, .52, .04], [.016, .72, .02], [.008, .74], [0, .745]]);
          k.near(1, () => { for (let i = 0; i < 6; i++) { const t = i / 6 * 2 * PI; k.tube(cloth, [[Math.sin(t) * .016, .1, Math.cos(t) * .016], [Math.sin(t + .5) * .042, .34, Math.cos(t + .5) * .042, .2], [Math.sin(t + 1) * .018, .7, Math.cos(t + 1) * .018]], .006, { ends: false }); } k.lathe(cloth, [[.042, .42], [.044, .43, .003], [.044, .45], [.04, .46]]); });
          k.tube(wood, [[0, .74, 0], [0, .86, 0, .03], [0, .89, .055, .03], [0, .83, .07]], .022, { size: (t) => .7 + .4 * t });
        }));
        // and a hat on one of the hooks: felt, a band round it, a crease in its crown
        const felt = k.of('felt', r.pick([0x4a4238, 0x3c3e44, 0x5a4c3c]), { grime: .6 });
        k.at([Math.sin(.1) * .17, 1.71, Math.cos(.1) * .17], [.1, .42, .06], () => {
          k.lathe(felt, [[.0, .066], [.04, .08, .02], [.082, .072, .018], [.09, .006, .004], [.15, -.002, .008], [.152, .006, .004], [.096, .013], [.088, .016]]);
          k.lathe(felt, [[.088, .012], [.084, .064, .016], [.04, .072], [0, .058]]);
          k.lathe(k.of('canvas', 0x1f1d1c), [[.0915, .014], [.0905, .044, .002]]);
        });
      } else {
        // the mackintosh, hung by its collar: it falls from the neck, the shoulders dropping either side, the sleeves flat against it
        const coat = k.of('canvas', 0xffffff, { tint: 2, grime: .8, wear: 1.2 }), seed = r.range(0, 9), a = r.range(-.3, .3) + PI / 4;
        k.at([Math.sin(a) * .085, 0, Math.cos(a) * .085], [a], () => {
          // [down from the collar, half across, half through, forward]
          const R = [[0, .045, .028, .02], [.022, .11, .045, .026], [.065, .18, .055, .038], [.15, .212, .064, .05], [.28, .19, .068, .056], [.45, .165, .065, .05], [.6, .17, .072, .05], [.82, .2, .085, .055], [1.02, .215, .092, .058]];
          const rows = R.length - 1, q = [40, 20, 10, 6][k.lod], top = 1.66;
          const P = (i, j, grow = 1) => {
            const [v, wx, dz, fz] = R[j], t = i / q * 2 * PI, cs = Math.cos(t), sn = Math.sin(t), fold = 1 + v * (.16 * Math.sin(t * 5 + seed) + .09 * Math.sin(t * 9 - seed * 2 + v * 3));
            const front = sn > 0 ? Math.exp(-(((t - PI / 2) / .12) ** 2)) * .012 : 0;
            return [Math.sign(cs) * Math.abs(cs) ** .75 * wx * grow * (1 + (fold - 1) * .4), top - v + .008 * Math.sin(t * 3 + seed) * v, fz + Math.sign(sn) * Math.abs(sn) ** .8 * dz * grow * fold - front];
          };
          k.grid(coat, q, rows, (i, j) => P(q - i, rows - j), { wrap: true });
          k.grid(coat, q, 1, (i, j) => (j ? P(i, 0) : [0, top + .012, .02]), { wrap: true });
          k.grid(k.of('dark', 0x1c1a17), q, 1, (i, j) => (j ? P(i, rows, .96) : [0, top - R[rows][0] + .05, R[rows][3]]), { wrap: true });
          // sleeves, down the sides
          for (const s of pair) {
            const pts = [[s * .15, top - .075, .035], [s * .235, top - .2, .056, .09], [s * .228, top - .45, .064, .2], [s * .238, top - .74, .072]];
            k.tube(coat, pts, .09, { section: [.066, .09, .03], up: [0, 0, 1], size: (t) => [(.55 + .6 * Math.min(1, t * 5)) * (1 - .22 * t), (.6 + .4 * Math.min(1, t * 5)) * (1 - .15 * t)] });
            k.near(1, () => k.tube(coat, [[s * .235, top - .68, .072], [s * .237, top - .705, .072]], .08, { section: [.064, .086, .03], up: [0, 0, 1] }));
          }
          // (what one sees into at the neck, and down to the first button)
          k.box(k.of('canvas', 0x2a2620, { grime: .5 }), [0, top - .135, .104], [.05, .15, .004], { r: 0, turn: [0, -.12, PI / 4] });
          k.tube(coat, [[-.085, top - .05, .085], [-.06, top - .012, .04, .04], [0, top + .004, .02, .06], [.06, top - .012, .04, .04], [.085, top - .05, .085]], .02, { section: [.036, .012, .005], up: [0, 0, 1] });
          // collar, lapels, buttons, pocket flaps, a belt hanging from its loops
          for (const s of pair) {
            k.at([s * .06, top - .085, .1], [s * .35, -.2, s * .42], () => k.box(k.of('canvas', 0xc4c4c4, { tint: 2, grime: .4, wear: 2 }), [0, 0, 0], [.058, .2, .013], { r: .004, up: 'z', corner: .016 }));
            k.at([s * .1, top - .66, .125], [s * .35, 0, s * .08], () => k.box(coat, [0, 0, 0], [.11, .032, .008], { r: .003 }));
          }
          const horn = k.of('gloss', 0x2e2218);
          k.near(1, () => { for (let i = 0; i < 4; i++) { const y = top - .25 - i * .13; k.drum(horn, [.022, y, .118 + .004 * i], .026, .007, { r: .002, turn: [0, PI / 2] }); } });
          k.tube(coat, [[-.172, top - .46, .07], [-.19, top - .66, .09, .1], [-.16, top - .86, .1]], .012, { section: [.045, .006, .002], up: [0, 0, 1] });
          k.box(k.of('brushed', 0x8a8670), [-.16, top - .885, .1], [.052, .048, .007], { r: .0022, up: 'z', corner: .006 });
        });
      }
    },
  },

  // The post trolley: a tube frame on four castors, two pressed trays with a lip, and the round that was never finished
  posttrolley: {
    size: [.9, 1.04, .68], shapes: 2, dress: (r) => [r.pick([0x8a8c88, 0x6e7468, 0x847a66])],
    make(k, { shape, r }) {
      const tube = k.of('chrome', 0xaeb0b0, { grime: .6, wear: 1.2 }), tray = k.of('powder', 0xffffff, { tint: 1, wear: 1.8, grime: .7 }), black = k.of('rubber', 0x2e2f32), grey = k.of('plastic', 0x55565a);
      const X = .34, Z = .23, yT = .72, yB = .26;
      for (const s of pair) for (const t of pair) {
        k.castor({ tyre: black, hub: grey, fork: tube, stem: tube }, [s * X, .158, t * Z], .1, { twin: false, yaw: r.range(-PI, PI) });
        k.drum(grey, [s * X, .148, t * Z], .034, .022, { r: .003 });
      }
      // two ends, each one tube up, over and down; on one the handle comes out further
      for (const s of pair) {
        k.tube(tube, [[s * X, .16, -Z], [s * X, .93, -Z, .05], [s * X, .93, Z, .05], [s * X, .16, Z]], .025);
        k.tube(tube, [[s * X, .5, -Z], [s * X, .5, Z]], .016);
      }
      k.tube(tube, [[X, .87, -Z], [X + .075, .955, -Z + .02, .04], [X + .075, .955, Z - .02, .04], [X, .87, Z]], .025);
      k.tube(black, [[X + .075, .955, -.14], [X + .075, .955, .14]], .033, { round: true });
      // the trays: a sheet with its edge turned up, a rolled lip
      for (const y of [yB, yT]) {
        const W = 2 * X - .032, D = 2 * Z + .004;
        k.box(tray, [0, y, 0], [W, .004, D], { r: .001 });
        for (const s of pair) { k.box(tray, [0, y + .045, s * (D / 2 - .001)], [W - .004, .09, .0026], { r: .001 }); k.box(tray, [s * (W / 2 - .001), y + .045, 0], [.0026, .09, D - .006], { r: .001 }); k.tube(tray, [[-W / 2, y + .092, s * (D / 2 - .001)], [W / 2, y + .092, s * (D / 2 - .001)]], .009); k.tube(tray, [[s * (W / 2 - .001), y + .092, -D / 2], [s * (W / 2 - .001), y + .092, D / 2]], .009); }
      }
      // what is in them: bundles of envelopes in rubber bands, big buff envelopes, a parcel tied up
      const post = [0xd9d4c2, 0xcfc6ac, 0xb89a68, 0xd8cfb8], band = k.of('rubber', 0x9a5a34, { grime: .5 });
      for (const [y, much] of [[yB + .002, .9], [yT + .002, .75]]) {
        let x = -X + .03;
        while (x < X - .1) {
          const what = r.int(0, 3), thick = r.range(.04, .1), lean = r.range(.05, .28), deep = r.range(.24, .36), up = r.range(.12, .17), c = r.pick(post), z = r.range(-.04, .04), tall = r.range(.03, .07);
          if (r() > much) { x += .08; continue; }
          if (what < 2) {   // a bundle on its edge, one leaning on the next
            const count = [9, 5, 1, 1][k.lod], each = thick / count;
            k.at([x + thick / 2, y + .0012, z], [0, 0, -lean * .6], () => {
              for (let i = 0; i < count; i++) k.box(k.of('paper', post[(i * 7 + what) % 4], { grime: .5, wear: 0 }), [-thick / 2 + (i + .5) * each, (up + ((i * 5) % 3) * .008) / 2, ((i * 3) % 4) * .004], [each * .86, up + ((i * 5) % 3) * .008, Math.min(deep, .24)], { r: 0 });
              k.near(1, () => { k.box(band, [0, up + .013, .004], [thick + .004, .0016, .005], { r: 0 }); for (const s of pair) k.box(band, [s * (thick / 2 + .001), up / 2 + .006, .004], [.0016, up + .012, .005], { r: 0 }); });
            });
            x += thick + .022;
          } else if (what === 2) {   // a few large ones lying flat
            const wide = .2 + thick;
            for (let i = 0; i < 4; i++) k.box(k.of('card', i % 2 ? 0xc0a064 : 0xb09058, { grime: .5 }), [x + wide / 2 + (i % 3 - 1) * .005, y + .0036 + i * .0062, z + (i % 2) * .008], [wide - .02, .0052, Math.min(.34, deep)], { r: .0008, turn: [(i % 3 - 1) * .05] });
            k.print([x + wide / 2, y + .027, z], [.09, .05], PRINTS.form, { turn: [0, -PI / 2] });
            x += wide + .012;
          } else {   // a parcel in brown paper, string round it
            const wide = .14 + thick;
            k.box(k.of('card', 0x93744a, { grime: .6, wear: 1.5 }), [x + wide / 2, y + tall / 2 + .001, z], [wide, tall, deep - .08], { r: .01 });
            k.near(1, () => { const string = k.of('canvas', 0xcfc4a4); k.box(string, [x + wide / 2, y + tall + .0026, z], [.004, .002, deep - .074], { r: 0 }); k.box(string, [x + wide / 2, y + tall + .0048, z], [wide + .004, .002, .004], { r: 0 }); for (const s of pair) { k.box(string, [x + wide / 2, y + tall / 2, z + s * ((deep - .08) / 2 + .001)], [.004, tall, .002], { r: 0 }); k.box(string, [x + wide / 2 + s * (wide / 2 + .001), y + tall / 2, z], [.002, tall, .004], { r: 0 }); } });
            k.box(k.of('paper', 0xd9d4c2), [x + wide * .62, y + tall + .0024, z + .04], [.07, .001, .04], { r: 0 }); k.print([x + wide * .62, y + tall + .0036, z + .04], [.062, .034], PRINTS.handwriting, { turn: [0, -PI / 2] });
            x += wide + .014;
          }
        }
      }
    },
  },

  // A box let into the floor. 0: shut, its lead still plugged in under the lid and lying about; 1: the lid up on two sockets
  socket: {
    size: [.74, .14, .74], shapes: 2,
    make(k, { shape, r }) {
      const plate = k.of('zinc', 0x77756a, { grime: .8, wear: 1.5 }), dark = k.of('dark', 0x101010), black = k.of('plastic', BLACK, { grime: .7 }), lead = k.of('rubber', r.pick([0x242426, 0x242426, 0x9a9484]), { grime: .6 }), brass = k.of('brass', 0xa89058, { grime: .7 });
      const S = .165;
      // the frame in the carpet, and the floor of the box
      for (const s of pair) { k.box(plate, [0, .0042, s * (S / 2 - .012)], [S, .008, .024], { r: .0025, corner: .006 }); k.box(plate, [s * (S / 2 - .012), .0042, 0], [.024, .008, S - .0485], { r: .0025 }); }
      k.box(dark, [0, .0012, 0], [S - .048, .002, S - .048], { r: 0 });
      k.near(1, () => { for (const s of pair) for (const t of pair) k.screw(brass, [s * (S / 2 - .012), .0084, t * (S / 2 - .012)], .008, [0, -PI / 2]); });
      const face = () => {
        for (const s of pair) {
          k.box(k.of('plastic', 0xbcb8a8, { grime: .8 }), [s * .028, .0052, -.004], [.048, .006, .066], { r: .0018, corner: .005 });
          k.near(1, () => { for (const [x, z, w, d] of [[0, -.012, .006, .011], [-.011, .009, .011, .0045], [.011, .009, .011, .0045]]) k.box(dark, [s * .028 + x, .0086, z - .004], [w, .0006, d], { r: 0 }); });
        }
      };
      let from;
      if (shape === 0) {
        k.box(plate, [0, .0112, -.002], [S - .044, .006, S - .05], { r: .002, corner: .006 });
        k.box(dark, [.035, .0112, .062], [.03, .0064, .012], { r: 0 });
        k.near(1, () => { k.tube(brass, Array.from({ length: 12 }, (_, i) => [Math.sin(i / 12 * 2 * PI) * .014, .0148, -.022 + Math.cos(i / 12 * 2 * PI) * .014]), .0034, { closed: true, ends: false }); });
        from = [[.035, .012, .058], [.04, .009, .1]];
      } else {
        face();
        from = null;
        k.at([0, .0078, -S / 2 + .022], [0, -r.range(1.7, 2.1)], () => { k.box(plate, [0, .0036, (S - .05) / 2], [S - .044, .0056, S - .05], { r: .002, corner: .006 }); k.near(1, () => { k.tube(brass, [[-.06, 0, 0], [.06, 0, 0]], .006); k.box(k.of('powder', 0x4a4942, { grime: .8 }), [0, -.0004, (S - .05) / 2], [S - .08, .002, S - .08], { r: 0 }); }); });
      }
      // the lead: from where it comes out it wanders off and ends in its plug
      let x = 0, z = 0, a = r.range(-.9, .9);
      const turn = r.range(-.9, .9), steps = [r(), r(), r(), r(), r()];
      if (from) {
        const pts = [...from];
        [x, , z] = pts.at(-1);
        for (let i = 0; i < 5; i++) { a += turn * .5 + (steps[i] - .5) * 1.5; x = Math.max(-.3, Math.min(.3, x + Math.sin(a) * .09)); z = Math.max(-.3, Math.min(.3, z + Math.cos(a) * .09)); pts.push([x, .0055, z]); }
        k.cable(lead, pts, .0095);
        k.at([x, 0, z], [a], () => {
          // the other end of it: a moulded connector
          k.box(black, [0, .011, .022], [.026, .02, .038], { r: .005 }); k.box(black, [0, .011, .048], [.02, .016, .016], { r: .002 });
          k.near(1, () => k.box(dark, [0, .011, .0564], [.012, .006, .001], { r: 0 }));
        });
      }
    },
  },
};
