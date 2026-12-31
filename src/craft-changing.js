// Crafted props (docs/models.md): what is in the changing rooms and on the walls of the sports centre (the lockers and the showers stand in
// the baths too). About 1985 to 1997. What hangs on a wall has it at z = 0 and is set back to it by `split`, whatever the depth of its cells.
import { poly, curve } from './kit.js';
import { PRINTS } from './finishes.js';
import { PI, pair, turned, bolt } from './craft-gymkit.js';
import { castor } from './craft-hall.js';

const WHITE = 0xd8d5ca, BLACK = 0x333437;
const LOCKERS = [0x5f7a86, 0x8d9a94, 0x8a5248, 0x4a6280, 0xa89e7e, 0x6b7f68];
const chrome = (k) => k.of('chrome', 0xc0c2c1, { grime: .6 });
// onto a wall: the recipe has it at z = 0
const onWall = (r, { d }, shape) => [[0, -d / 2, 0, shape]];

// ------------------------------------------------------------------------------------------------ lockers, a column at a time
// A column 372 across, 500 deep, on a plinth that is set back, under a top that slopes so that nothing is left on it.
// 0: one tall door; 1: two, one over the other; 2: the tall one not shut; 3: two, the upper not shut
const PITCH = .375;
function lockerDoor(k, F, w, h, open, r) {
  const { paint, dark, steel, knob } = F;
  // hinged at its left edge: turned about that
  k.at([-w / 2, 0, 0], [-open], () => k.at([w / 2, 0, 0], () => {
    if (k.lod > 1) { k.box(paint, [0, 0, -.009], [w, h, .016], { r: 0 }); k.near(2, () => k.box(dark, [0, h / 2 - .12, .0004], [w * .5, .06, .0012], { r: 0 })); return; }
    k.box(paint, [0, 0, -.009], [w, h, .018], { r: k.lod ? 0 : .004, up: 'z', corner: .004 });
    // the air holes: pressed lips over slots, top and bottom
    for (const y of [h / 2 - .1, -h / 2 + .1]) if (h > .9 || y > 0) {
      for (let i = 0; i < 4; i++) {
        k.box(dark, [0, y + i * .022 - .033, .0004], [w * .56, .007, .0012], { r: 0 });
        k.near(0, () => k.box(paint, [0, y + i * .022 - .027, .0024], [w * .58, .006, .006], { r: .0024, up: 'z' }));
      }
    }
    // the number on its plate, the hasp and, now and then, a padlock left in it
    k.near(1, () => { k.box(steel, [0, h / 2 - .2, .0012], [.064, .036, .003], { r: .001, up: 'z' }); k.print([0, h / 2 - .2, .0031], [.052, .026], PRINTS.plate, { paper: 0xd2cfc2 }); });
    const hx = w / 2 - .035, hy = h > .9 ? -.02 : -.04;
    k.box(knob, [hx, hy, .006], [.026, .082, .012], { r: .004 });
    k.near(1, () => {
      k.box(steel, [hx - .004, hy - .058, .002], [.045, .022, .004], { r: .001 });
      k.tube(steel, [[hx, hy - .058, .004], [hx, hy - .058, .022, .006], [hx + .004, hy - .072, .02]], .006, {});
    });
    if (r < .3 && !open) k.near(1, () => {
      const brass = k.of('brass', 0xaa8d52, { wear: 1.5 });
      k.tube(chrome(k), [[hx - .012, hy - .09, .02], [hx - .012, hy - .062, .02, .011], [hx + .012, hy - .062, .02, .011], [hx + .012, hy - .09, .02]], .0055, {});
      k.box(brass, [hx, hy - .11, .02], [.036, .042, .016], { r: .006 });
    });
    k.near(0, () => { for (const y of [h / 2 - .07, -h / 2 + .07]) k.drum(steel, [-w / 2 + .004, y - .03, .0015], .011, .06, { r: .002 }); });
  }));
}
function lockers(k, { shape, r }) {
  const paint = k.of('powder', 0xffffff, { tint: 1, wear: 1.6, grime: .65 }), dark = k.of('dark', 0x141617), steel = k.of('steel', 0xa3a6a6), knob = k.of('plastic', BLACK);
  const F = { paint, dark, steel, knob }, W = .372, D = .48, y0 = .09, y1 = 1.79, H = y1 - y0, two = shape === 1 || shape === 3, locks = [r(), r()], swing = r.range(.45, 1.35), towel = r();
  // the plinth it stands on, set back and dented where feet go
  k.box(k.of('powder', 0x35373a, { wear: 1.8, grime: .9 }), [0, y0 / 2, -.04], [W - .006, y0, D - .09], { r: 0 });
  // the carcass: sides, back, shelf; its front is a frame that the doors sit in
  if (k.lod > 2) { k.box(paint, [0, (y0 + y1) / 2, -.02], [W, H, D - .01], { r: 0 }); k.box(paint, [0, y1 + .05, -.04], [W, .1, D - .08], { r: 0 }); return; }
  const open = shape === 2 || shape === 3;
  if (open) {
    for (const s of pair) k.box(paint, [s * (W / 2 - .006), (y0 + y1) / 2, -.02], [.012, H, D - .012], { r: 0 });
    k.box(paint, [0, (y0 + y1) / 2, -.254], [W - .024, H, .008], { r: 0 });
    k.box(dark, [0, (y0 + y1) / 2, -.247], [W - .03, H - .01, .002], { r: 0 });
    k.box(paint, [0, y0 + .006, -.02], [W - .024, .012, D - .02], { r: 0 }); k.box(paint, [0, 1.5, -.035], [W - .024, .012, D - .05], { r: 0 });
    if (two) k.box(paint, [0, (y0 + y1) / 2, -.03], [W - .024, .014, D - .04], { r: 0 });
    k.near(1, () => { for (const s of pair) k.tube(steel, [[s * .08, 1.44, -.23], [s * .08, 1.4, -.2, .01], [s * .08, 1.42, -.17]], .007, {}); });
    if (towel < .6) k.cloth(k.of('terry', towel < .3 ? WHITE : 0x6d8a93, { grime: .5 }), [-.02, 1.46, -.16], [.2, .42], { solids: [{ rod: [-.1, 1.42, -.19, .1, 1.42, -.19, .012] }], pins: [[.3, .5, -.07, 1.42, -.175], [.7, .5, .02, 1.42, -.175]], crumpled: .15, turn: 0, time: 70 });
  } else {
    k.box(paint, [0, (y0 + y1) / 2, -.03], [W, H, D - .03], { r: 0 });
    k.box(dark, [0, (y0 + y1) / 2, .2255], [W - .024, H - .024, .001], { r: 0 });
  }
  // the frame round the doors
  for (const s of pair) k.box(paint, [s * (W / 2 - .0085), (y0 + y1) / 2, .2315], [.017, H, .017], { r: k.lod ? 0 : .003 });
  for (const y of two ? [y0 + .012, (y0 + y1) / 2, y1 - .012] : [y0 + .012, y1 - .012]) k.box(paint, [0, y, .2308], [W - .034, .024, .0156], { r: 0 });
  // the doors, set back a hair inside it
  const dw = W - .039, mid = (y0 + y1) / 2, h = two ? H / 2 - .042 : H - .054;
  if (two) {
    k.at([0, y0 + .027 + h / 2, .237], () => lockerDoor(k, F, dw, h, 0, locks[0]));
    k.at([0, mid + .015 + h / 2, .237], () => lockerDoor(k, F, dw, h, open ? swing : 0, locks[1]));
  } else k.at([0, mid, .237], () => lockerDoor(k, F, dw, h, open ? swing : 0, locks[0]));
  // (the top: a sheet that slopes to the front)
  k.side([0, 0, 0], () => k.extrude(paint, poly(k, [[.24, y1], [.24, y1 + .022], [-.254, y1 + .11], [-.254, y1]]), W, { r: k.lod ? 0 : .003 }));
}

// a whole bank: one column after another, all with one door or all with two, one here and there not shut
function bank(r, { w }) {
  const out = [], n = Math.max(1, Math.floor(w / PITCH + .01)), two = r() < .45 ? 1 : 0;
  for (let i = 0; i < n; i++) out.push([(i - (n - 1) / 2) * PITCH, 0, 0, two + (r() < .09 ? 2 : 0)]);
  return out;
}

// ------------------------------------------------------------------------------------------------ showers
// What is left of one on its wall. 0: a mixer with a lever, a riser on two brackets and a rose; 1: the sort that is pushed and runs for half a
// minute, a head that cannot be broken off; 2: a handset on a rail, its hose hanging
function shower(k, { shape, r }) {
  const c = k.of('chrome', 0xc4c6c5, { grime: .7, wear: 1.2 }), dull = k.of('steel', 0xa9acad, { grime: .8 }), black = k.of('plastic', BLACK, { grime: .7 }), dark = k.of('dark', 0x14171a);
  const soap = r() < .5, turn = r.range(-1, 1), piece = r.pick([0xd8b8a8, 0xd9d4bb, 0xa8c4b0]);
  const rosette = (y, x = 0, d = .06) => turned(k, c, [[d / 2, 0], [d / 2 - .003, .007], [d * .3, .012], [0, .012]], [x, y, 0], [0, PI / 2], [16, 10, 8, 6]);
  const bracket = (y) => { k.near(2, () => { rosette(y, 0, .05); k.tube(c, [[0, y, .008], [0, y, .04]], .014, {}); turned(k, c, [[.017, -.014], [.017, .014]], [0, y, .046], [0], [12, 8]); }); };
  // the rose: a shallow bell of chrome with its face full of holes
  const rose = (y, z, tip, D) => k.at([0, y, z], [0, tip], () => {
    turned(k, c, [[.012, .05], [.02, .036], [D / 2 - .006, .006], [D / 2, -.004], [D / 2 - .004, -.012], [0, -.012]], [0, 0, 0], [0], [20, 12, 8, 6]);
    k.near(1, () => turned(k, dull, [[D / 2 - .012, -.0128], [0, -.0128]], [0, 0, 0], [0], [16, 10]));
    k.near(0, () => { for (const [n, q] of [[6, .3], [12, .62]]) for (let i = 0; i < n; i++) { const a = i / n * 2 * PI + q; k.box(dark, [Math.cos(a) * D / 2 * q, -.0131, Math.sin(a) * D / 2 * q], [.005, .0006, .005], { r: 0 }); } });
  });
  if (shape === 0) {
    // the body of the mixer between its two inlets, the lever on the front
    for (const s of pair) { rosette(1.08, s * .075); k.tube(c, [[s * .075, 1.08, .008], [s * .075, 1.08, .055]], .026, {}); }
    k.tube(c, [[-.105, 1.08, .058], [.105, 1.08, .058]], .06, {});
    for (const s of pair) turned(k, c, [[.032, 0], [.028, .018], [0, .02]], [s * .105, 1.08, .058], [0, 0, -s * PI / 2], [14, 10, 8]);
    k.tube(c, [[0, 1.08, .058], [0, 1.08, .105]], .034, {});
    k.tube(c, [[0, 1.08, .1], [Math.sin(turn) * .085, 1.08 + Math.cos(turn) * .085, .112]], .016, { size: (t) => 1 - .3 * t });
    k.tube(c, [[0, 1.1, .058], [0, 2.12, .058, .06], [0, 2.17, .2, .08], [0, 2.11, .3]], .032, {});
    bracket(1.5); bracket(1.98);
    rose(2.07, .34, -.55, .135);
  } else if (shape === 1) {
    // a plate with a button that stands out of it, and above it a head turned downwards, all one casting
    k.box(dull, [0, 1.16, .004], [.15, .2, .008], { r: .003, up: 'z', corner: .02 });
    turned(k, c, [[.036, 0], [.036, .014], [.028, .018], [.028, .034], [.022, .04], [0, .042]], [0, 1.16, .008], [0, PI / 2], [20, 12, 8, 6]);
    k.near(0, () => { for (const x of pair) for (const y of pair) bolt(k, { bolt: c }, [x * .056, 1.16 + y * .081, .009], [0], .009); });
    k.box(dull, [0, 2.1, .004], [.13, .15, .008], { r: .003, up: 'z', corner: .03 });
    k.tube(c, [[0, 2.11, .006], [0, 2.085, .105]], .07, { size: (t) => 1 - .15 * t });
    rose(2.07, .12, -1.0, .11);
  } else {
    rosette(1.02, 0, .085); k.tube(c, [[0, 1.02, .01], [0, 1.02, .08]], .032, {});
    for (const s of pair) k.tube(c, [[0, 1.02, .066], [s * .075, 1.02, .072]], .02, { size: (t) => 1 - .4 * t });
    k.tube(c, [[0, 1.22, .048], [0, 2.02, .048]], .028, {}); for (const y of [1.22, 2.02]) { rosette(y, 0, .044); k.tube(c, [[0, y, .006], [0, y, .05]], .018, {}); }
    const hy = 1.72;
    k.box(black, [0, hy, .062], [.036, .05, .048], { r: .008 });
    k.tube(c, [[0, hy - .12, .1], [0, hy + .06, .082]], .024, {});
    rose(hy + .1, .1, -1.25, .11);
    if (k.lod < 2) k.cable(c, [[0, hy - .12, .1], [.015, 1.3, .11], [.07, .86, .09], [.02, .78, .06], [0, .9, .03], [-.004, .99, .05]], .02);
  }
  // a wire shelf for the soap
  k.near(1, () => {
    const x = shape === 2 ? .17 : .16, y = 1.24;
    for (const s of pair) k.tube(c, [[x + s * .05, y + .04, .004], [x + s * .05, y, .01, .006], [x + s * .05, y, .085, .006], [x + s * .05, y + .018, .085]], .006, {});
    for (let i = 0; i < 4; i++) k.tube(c, [[x - .05, y, .018 + i * .02], [x + .05, y, .018 + i * .02]], .005, {});
    if (soap) k.box(k.of('gloss', piece, { gloss: -.6, grime: .2 }), [x, y + .014, .048], [.072, .022, .046], { r: .009, turn: [turn * .3] });
  });
  // the drain in the floor
  turned(k, dull, [[.075, 0], [.072, .004], [.062, .0045], [0, .0045]], [0, 0, .34], [0], [20, 12, 8, 6]);
  k.near(1, () => { for (let i = -3; i <= 3; i++) k.box(dark, [0, .0049, .34 + i * .015], [2 * Math.sqrt(Math.max(0, .055 * .055 - (i * .015) ** 2)) * .92, .0008, .006], { r: 0 }); });
}

// ------------------------------------------------------------------------------------------------ the laundry's cart
// A canvas bag hung in a frame of tube on four castors, heaped with towels. About 90 x 70 and 90 high
function gymbin(k, { r }) {
  const steel = k.of('steel', 0xb4b7b6, { grime: .7 }), canvas = k.of('canvas', 0xffffff, { tint: 1, grime: .8 }), dark = k.of('dark', 0x202020);
  const P = { rubber: k.of('rubber', 0x333437), steel, bolt: steel, black: k.of('plastic', BLACK) };
  const X = .42, Z = .31, top = .82, yaws = [0, 1, 2, 3].map(() => r.range(-PI, PI)), heap = [], tones = [WHITE, WHITE, 0x7f98a2, 0xb9ac96];
  for (let i = 0; i < 6; i++) heap.push([r.range(-.24, .24), r.range(-.14, .14), r.range(-PI, PI), r.pick(tones), r.range(-.18, .18), r.range(.2, .32), r.range(.16, .24)]);
  const hang = r.range(-.18, .18), hung = r.pick(tones);
  for (const s of pair) {
    // the side frame: up from the castor, along the top, down again
    k.tube(steel, [[s * X, .12, -Z], [s * X, top, -Z, .08], [s * X, top, Z, .08], [s * X, .12, Z]], .028, { ends: false });
    k.tube(steel, [[s * X, .15, -Z], [s * X, .15, Z]], .025, {});
    for (const t of pair) castor(k, P, s * X, .12, t * Z, yaws[(s > 0 ? 2 : 0) + (t > 0 ? 1 : 0)], .09);
  }
  for (const t of pair) { k.tube(steel, [[-X, top, t * (Z + .002)], [X, top, t * (Z + .002)]], .027, {}); k.tube(steel, [[-X, .148, t * (Z - .03)], [X, .148, t * (Z - .03)]], .022, {}); }
  // the bag: hung from the rim, its sides bellying a little, its bottom sagging
  const sec = (y, w, d, corner) => ({ y, w, d, corner });
  k.loft(canvas, [sec(.2, .66, .48, .14), sec(.27, .76, .57, .11), sec(.52, .81, .605, .09), sec(top - .02, .808, .598, .07)], { wall: .006, smooth: true, r: .02 });
  k.near(2, () => { for (const t of pair) k.box(k.of('canvas', 0x6a624a, { grime: .7 }), [0, top - .05, t * .3], [.78, .045, .006], { r: 0 }); });
  // towels, thrown in: the lower ones only fill it, the upper are soft folds that hang over
  k.box(k.of('terry', 0xa9a79c, { grime: .7 }), [0, top - .2, 0], [.74, .05, .54], { r: .02, corner: .08 });
  for (const [i, [x, z, a, tone, tilt, w, d]] of heap.entries()) {
    const terry = k.of('terry', tone, { grime: .55 });
    k.at([x, top - .14 + i * .015, z], [a, tilt, tilt * .5], () => {
      if (k.lod > 0) k.box(terry, [0, 0, 0], [w, .045, d], { r: k.lod > 1 ? 0 : .018, corner: k.lod > 1 ? 0 : .05 });
      else {
        const row = (y, i, x = 0) => ({ y, w: w - 2 * i, d: d - 2 * i, corner: Math.max(.01, .07 - i), x });
        k.bend(([x, y, z]) => [x, y + .012 * Math.sin(x * 23 + i) * Math.cos(z * 19 - i) - 1.1 * x * x, z], .35, () => k.loft(terry, [row(-.024, .03), row(-.012, .004), row(.008, 0), row(.028, .03, .012), row(.034, .07, .02)], {}));
      }
    });
  }
  // the last ones in lie crumpled on top of the rest
  for (const [i, tone] of [WHITE, 0x7f98a2, WHITE].entries()) k.cloth(k.of('terry', tone, { grime: .5 }), [(i - 1) * .22 + hang * .5, top + .1 + i * .02, (i % 2 ? .08 : -.07)], [.38, .34], { solids: [{ box: [0, top - .16 + i * .016, 0, .74, .16, .54] }, { box: [(i - 1) * .1, top - .05 + i * .022, 0, .24, .08, .3] }], crumpled: .3 + .12 * i, turn: hang * 9 + i * 2.1, time: 70, thick: .014 });
  const cloth = k.of('terry', hung, { grime: .5 });
  k.cloth(cloth, [hang, top + .12, Z - .06], [.3, .46], { solids: [{ rod: [-X, top, Z, X, top, Z, .016] }, { box: [0, top - .3, 0, .82, .56, .6] }, { box: [0, top - .06, 0, .7, .1, .5] }], crumpled: .14, time: 100 });
}

// ------------------------------------------------------------------------------------------------ against fire, against a fall
// An extinguisher on its hook, under a red square that says where to look for it
function gymext(k, { shape, r }) {
  const red = k.of('enamel', 0x9d2a20, { wear: 1.4, grime: .6 }), black = k.of('plastic', BLACK, { grime: .6 }), c = chrome(k), rubber = k.of('rubber', 0x26272a);
  const z = .115, turn = r.range(-.25, .25), R = .082, y0 = .06;
  // the bracket on the wall and the strap it holds it with
  k.box(black, [0, .42, .006], [.07, .34, .012], { r: .003 });
  k.near(1, () => { k.box(black, [0, .58, .022], [.05, .012, .032], { r: .003 }); for (const h of [.3, .54]) bolt(k, { bolt: c }, [0, h, .013], [0], .012); });
  k.at([0, 0, z], [turn], () => {
    // the cylinder: a domed foot on a ring, a long shoulder, the neck
    turned(k, red, [[0, y0 + .012], [R - .018, y0 + .004], [R - .004, y0 + .014], [R, y0 + .034], [R, y0 + .42], [R - .006, y0 + .45], [R - .026, y0 + .478], [.028, y0 + .492], [.026, y0 + .505]], [0, 0, 0], [0], [24, 16, 10, 8]);
    turned(k, black, [[R - .012, y0 - .004], [R + .002, y0], [R + .002, y0 + .022], [R - .003, y0 + .024]], [0, 0, 0], [0], [24, 16, 10, 8]);
    // the valve, the two levers, the pin with its ring, the dial
    turned(k, c, [[.026, 0], [.028, .006], [.024, .03], [.016, .048], [0, .05]], [0, y0 + .5, 0], [0], [16, 10, 8, 6]);
    k.tube(black, [[0, y0 + .545, -.012], [0, y0 + .566, .035, .02], [0, y0 + .558, .108]], .02, { section: [.024, .009, .003] });
    k.tube(black, [[0, y0 + .522, -.008], [0, y0 + .526, .035, .015], [0, y0 + .51, .098]], .02, { section: [.022, .008, .003] });
    k.near(1, () => {
      k.tube(c, [[-.03, y0 + .54, .012], [.03, y0 + .54, .012]], .005, {}); k.tube(c, [[.03, y0 + .54, .012], [.046, y0 + .53, .012, .01], [.048, y0 + .556, .012, .01], [.031, y0 + .545, .012]], .0035, {});
      k.drum(c, [0, y0 + .525, -.034], .032, .012, { turn: [0, PI / 2], r: .003 }); k.at([0, y0 + .525, -.0405], [PI], () => k.print([0, 0, 0], [.024, .024], PRINTS.gauge, { paper: 0xdad8cc }));
    });
    // the hose, down to its horn
    if (k.lod < 3) k.tube(rubber, curve(k, [[-.022, y0 + .52, .01], [-.075, y0 + .53, .02], [-.108, y0 + .46, .04], [-.102, y0 + .3, .068], [-.096, y0 + .2, .072]]), .022);
    k.tube(black, [[-.096, y0 + .205, .072], [-.094, y0 + .06, .076]], .05, { size: (t) => .55 + .55 * t * t });
    k.near(2, () => turned(k, black, [[R + .004, 0], [R + .004, .018]], [0, y0 + .34, 0], [0], [24, 14, 10]));
    // what is printed on it
    if (k.lod < 3) k.page(k.of('print', 0xd9d6c6, { grime: .3 }), [10, 6, 4, 4][k.lod], 1, (u, v) => { const a = (u - .5) * 1.5; return [Math.sin(a) * (R + .0007), y0 + .12 + v * .17, Math.cos(a) * (R + .0007)]; }, PRINTS.notice);
    k.near(1, () => k.at([-.02, y0 + .494, .05], [.3, -.5, .4], () => { k.box(k.of('card', 0xc7a83a, { grime: .4 }), [0, -.035, 0], [.04, .064, .001], { r: 0 }); }));
  });
  // the sign: a red plate, a frame and a white flame and drum, nothing to read
  const sy = 1.14, white = k.of('enamel', WHITE, { grime: .5 });
  k.box(red, [0, sy, .004], [.22, .22, .006], { r: .0015, up: 'z', corner: .012 });
  k.near(2, () => {
    k.extrude(white, poly(k, [[-.012, -.062], [-.03, -.04, .012], [-.026, .004, .02], [.004, .062, .006], [.01, .02, .012], [.028, .034, .006], [.034, -.022, .02], [.014, -.062, .012]].map(([x, y, q]) => [x + .03, y + sy, q])), .0016, { r: 0 });
    k.box(white, [-.04, sy - .014, .0085], [.042, .096, .002], { r: .001, up: 'z', corner: .016 });
    k.box(white, [-.04, sy + .044, .0085], [.014, .022, .002], { r: 0 });
  });
}
// A hose on its drum, red, the valve above it, the nozzle on its clip
function gymhose(k, { r }) {
  const red = k.of('enamel', 0x9a2b22, { wear: 1.5, grime: .7 }), hose = k.of('canvas', 0xa63a2c, { grime: .8 }), c = chrome(k), brass = k.of('brass', 0xac8c50, { wear: 1.4, grime: .7 }), black = k.of('plastic', BLACK);
  const spin = r.range(-PI, PI), y = .6, z = .115;
  // the plate and the arm it swings on
  k.box(red, [.3, y, .006], [.05, .34, .012], { r: .003 });
  for (const h of [-.14, .14]) k.near(1, () => bolt(k, { bolt: c }, [.3, y + h, .013], [0], .012));
  for (const h of [-.11, .11]) k.tube(red, [[.3, y + h * .6, .012], [.3, y + h * .6, .05, .03], [.02, y, .045]], .026, {});
  // two discs of sheet, pierced, and the hub between them
  for (const s of pair) {
    const zz = z + s * .06;
    turned(k, red, [[.05, -.004], [.275, -.004], [.29, 0], [.275, .004], [.05, .004]], [0, y, zz], [0, PI / 2], [36, 20, 12, 8]);
    k.near(1, () => k.ring(1, () => { for (let i = 0; i < 6; i++) { const a = spin + i / 6 * 2 * PI; k.box(red, [Math.cos(a) * .15, y + Math.sin(a) * .15, zz + s * .0048], [.2, .026, .0024], { r: 0, turn: [0, 0, a] }); } }));
  }
  turned(k, red, [[.06, -.058], [.06, .058]], [0, y, z], [0, PI / 2], [16, 10, 8]);
  k.near(2, () => turned(k, c, [[.045, 0], [.04, .012], [.012, .016], [.012, .03], [0, .03]], [0, y, z + .0645], [0, PI / 2], [18, 12, 8]));
  // the hose, wound on it flat
  if (k.lod > 1) turned(k, hose, [[.08, .044], [.235, .044], [.235, -.044], [.08, -.044]], [0, y, z], [0, PI / 2], [20, 20, 12, 8]);
  else for (const [i, zz] of [-.03, 0, .03].entries()) {
    const points = [], per = k.lod ? 12 : 22, turns = 5;
    for (let j = 0; j <= per * turns; j++) { const a = spin + i * 2.1 + j / per * 2 * PI, R = .085 + .03 * j / per; points.push([Math.cos(a) * R, y + Math.sin(a) * R, z + zz]); }
    k.tube(hose, points, .029, { ends: false });
  }
  // the end of it, down to the nozzle in its clip
  k.tube(hose, curve(k, [[.03, y - .235, z + .03], [-.1, y - .27, z + .04], [-.3, y - .2, z + .02], [-.36, y - .02, z - .05]]), .029);
  k.tube(brass, [[-.36, y - .02, z - .05], [-.366, y + .05, z - .056]], .04, {}); turned(k, brass, [[.022, 0], [.024, .03], [.012, .15], [.016, .17], [0, .17]], [-.366, y + .05, z - .056], [0, .0, .08], [16, 10, 8, 6]);
  k.box(red, [-.366, y + .09, .03], [.03, .05, .06], { r: .004 });
  // the pipe that feeds it, its valve and the wheel on it
  k.tube(red, [[.02, y, .045], [-.18, y + .05, .045, .04], [-.2, y + .5, .045, .05], [-.2, y + .5, .0]], .046, {});
  k.tube(brass, [[-.2, y + .34, .045], [-.2, y + .42, .045]], .07, {}); k.tube(brass, [[-.2, y + .38, .045], [-.2, y + .38, .12]], .022, {});
  k.near(2, () => { const n = k.lod ? 10 : 18; k.tube(red, Array.from({ length: n }, (_, i) => [-.2 + Math.cos(i / n * 2 * PI) * .065, y + .38 + Math.sin(i / n * 2 * PI) * .065, .125]), .014, { closed: true, ends: false }); for (let i = 0; i < 4; i++) { const a = spin + i * PI / 2; k.tube(red, [[-.2, y + .38, .122], [-.2 + Math.cos(a) * .064, y + .38 + Math.sin(a) * .064, .125]], .009, {}); } });
}
// A stretcher hung on two brackets: poles of ash with rubber grips, canvas between them, the straps done up round it
function gymstretcher(k, { r }) {
  const ash = k.of('varnish', 0xb0905f, { wear: 1.6, grime: .7 }), canvas = k.of('canvas', 0x596544, { grime: .7, wear: 1.3 }), rubber = k.of('rubber', 0x2f3033), steel = k.of('powder', 0x54585b, { wear: 1.6 }), strap = k.of('canvas', 0x3b3d42, { grime: .6 }), buckle = k.of('steel', 0x9a9da0);
  const L = 1.86, y = .4, H = .5, sag = r.range(.012, .03);
  for (const s of pair) {
    const h = y + s * H / 2;
    k.tube(ash, [[-L / 2 - .08, h, .075], [L / 2 + .08, h, .075]], .042, {});
    for (const t of pair) { k.tube(rubber, [[t * (L / 2 + .06), h, .075], [t * (L / 2 + .2), h, .075]], .048, { round: true }); }
    k.near(1, () => { for (const t of pair) k.tube(buckle, [[t * (L / 2 - .02), h, .075], [t * (L / 2 + .01), h, .075]], .049, {}); });
  }
  // the canvas, stitched round the poles and hanging a little slack between them
  const n = [10, 6, 2, 1][k.lod], m = [8, 6, 4, 2][k.lod];
  const P = (u, v) => { const w = Math.sin(v * PI); return [(u - .5) * L * .9, y - H / 2 + v * H - sag * w * .4, .075 + .024 * (1 - w) + sag * w * (1 + .5 * Math.sin(u * 9))]; };
  k.grid(canvas, n, m, (i, j) => P(i / n, j / m)); k.grid(canvas, n, m, (i, j) => { const p = P(1 - i / n, j / m); return [p[0], p[1], p[2] - .004]; });
  k.near(1, () => { for (const s of pair) k.tube(canvas, [[-L * .45, y + s * H / 2, .076], [L * .45, y + s * H / 2, .076]], .047, { ends: false }); });
  // two straps round it, each with its buckle
  for (const x of [-L * .24, L * .27]) {
    k.at([x, 0, 0], () => {
      k.box(strap, [0, y, .112], [.05, H + .046, .004], { r: .001 });
      for (const s of pair) k.box(strap, [0, y + s * (H / 2 + .023), .09], [.05, .004, .048], { r: .001 });
      k.near(1, () => { k.box(buckle, [0, y + .06, .116], [.062, .046, .005], { r: .002, up: 'z', corner: .006 }); k.box(strap, [0, y - .02, .117], [.044, .12, .003], { r: 0 }); });
    });
    // the bracket under it
    k.near(2, () => { k.tube(steel, [[x * 1.55, y - H / 2 - .12, .008], [x * 1.55, y - H / 2 - .035, .008, .02], [x * 1.55, y - H / 2 - .035, .12, .015], [x * 1.55, y - H / 2 + .015, .12]], .03, { section: [.035, .006, .002], up: [1, 0, 0] }); k.box(steel, [x * 1.55, y - H / 2 - .1, .004], [.05, .09, .008], { r: .002 }); });
  }
}
// The couch in the first aid room: a frame of tube, a pad with a head that lifts, a roll of paper to lie on
function gymcouch(k, { shape, r }) {
  const vinyl = k.of('vinyl', 0xffffff, { tint: 1, wear: 1.3, grime: .5 }), steel = k.of('powder', 0xc9c8c0, { wear: 1.4, grime: .6 }), c = chrome(k), rubber = k.of('rubber', 0x333437), paper = k.of('paper', 0xe9e6da, { grime: .35, wear: 0 });
  const lift = .22, H = .7, W = .66, torn = r.range(-.02, .06);
  for (const s of pair) {
    const x = s * .72;
    for (const t of pair) { k.tube(steel, [[x + s * .07, .025, t * .31], [x, H - .1, t * .27]], .038, {}); turned(k, rubber, [[.028, 0], [.026, .03], [.021, .032]], [x + s * .07, 0, t * .31], [0], [12, 8, 6]); }
    k.tube(steel, [[x, H - .1, -.27], [x, H - .1, .27]], .036, {});
    k.tube(steel, [[x + s * .045, .24, -.29], [x + s * .045, .24, .29]], .028, {});
  }
  for (const t of pair) k.tube(steel, [[-.72, H - .1, t * .27], [.72, H - .1, t * .27]], .035, {});
  k.tube(steel, [[-.765, .242, 0], [.765, .242, 0]], .027, {});
  // the pad: a long part and a head, propped, with a slot for the face in it
  const pad = (x, L) => {
    k.box(steel, [x, H - .072, 0], [L - .03, .022, W - .05], { r: .002 });
    const row = (y, i) => ({ y, w: L - 2 * i, d: W - 2 * i, corner: Math.max(.008, .05 - i), x });
    if (k.lod > 1) k.box(vinyl, [x, H - .02, 0], [L, .08, W], { r: 0 });
    else k.loft(vinyl, [row(H - .061, .008), row(H - .048, 0), row(H - .008, -.002), row(H + .012, .01), row(H + .018, .04)], {});
  };
  pad(-.22, 1.36);
  k.at([.474, H - .06, 0], [0, 0, lift], () => k.at([-.474, -H + .06, 0], () => {
    pad(.72, .48);
    k.near(1, () => { k.box(k.of('dark', 0x14110f), [.74, H + .0188, 0], [.17, .001, .095], { r: 0, corner: .045 }); const n = k.lod ? 10 : 18; k.tube(vinyl, Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI; return [.74 + Math.cos(a) * .096, H + .017, Math.sin(a) * .058]; }), .02, { closed: true, ends: false }); });
  }));
  k.tube(c, [[.62, H - .09, 0], [.56, H - .16, 0, .02], [.5, H - .1, 0]], .012, {});
  // the roll on its bar at the foot, and the sheet pulled off it
  for (const s of pair) k.near(2, () => k.tube(c, [[-.84, H - .1, s * .3], [-.985, H - .11, s * .31, .02], [-.985, H - .05, s * .31]], .012, {}));
  turned(k, paper, [[.02, -.27], [.062, -.27], [.066, -.264], [.066, .264], [.062, .27], [.02, .27]], [-.975, H - .045, 0], [0, PI / 2], [18, 12, 10, 8]);
  const n = [16, 10, 4, 2][k.lod], path = [[-1.038, H - .03], [-1.0, H + .02], [-.95, H + .027], [-.9, H + .022], [-.6, H + .0235], [-.2, H + .022], [.2, H + .0235], [.36 + torn, H + .0225]];
  const line = curve(k, path), at = (u) => { const q = u * (line.length - 1), i = Math.min(line.length - 2, Math.floor(q)), t = q - i; return [line[i][0] + (line[i + 1][0] - line[i][0]) * t, line[i][1] + (line[i + 1][1] - line[i][1]) * t]; };
  const m = Math.max(n, k.lod > 1 ? 4 : 12);
  k.grid(paper, m, 3, (i, j) => { const [x, y] = at(i / m), z = -.24 + j * .16; return [x + (i === m ? .012 * Math.sin(j * 2.6) : 0), y + .0025 * Math.sin(i * 2.3 + j * 1.7) * (x > -.9 ? 1 : 0), -z]; });
}

export const CHANGING = {
  lockers: { size: [-.19, 0, -.28, .19, 1.9, .72], shapes: 4, dress: (r) => [r.pick(LOCKERS)], split: bank, make: lockers },
  shower: { size: [-.14, 0, 0, .24, 2.22, .42], shapes: 3, split: onWall, make: shower },
  gymbin: { size: [1.0, .98, .84], shapes: 2, dress: (r) => [r.pick([0x8a8266, 0x54657a, 0x7b7f62])], make: gymbin },
  gymext: { size: [-.14, 0, 0, .14, 1.27, .26], split: onWall, make: gymext },
  gymhose: { size: [-.42, .26, 0, .36, 1.18, .22], split: onWall, make: gymhose },
  gymstretcher: { size: [-1.14, 0, -.02, 1.14, .72, .16], split: onWall, make: gymstretcher },
  gymcouch: { size: [-1.07, 0, -.36, 1.02, .9, .36], dress: (r) => [r.pick([0x2f4a5c, 0x2b2f36, 0x4a5c3a, 0x6c2f2a])], make: gymcouch },
};
