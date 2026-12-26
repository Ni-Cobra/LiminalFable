// What else there is in the sports centre (level 3), in the manner of models.js, which calls these for the names it does not know itself.
// Some stand on the floor; the others hang on a wall, whose plane is at z = -d / 2 (arch-sports.js, `hang`). Nothing has writing on it.
const WOOD = 1, METAL = 2, FABRIC = 3, OPAL = 4, BASKET = 21;   // (BASKET: how a basketball is drawn, materials.js)
const PI = Math.PI, pair = [-1, 1];
const ink = 0x202326, rubber = 0x141519, chrome = 0xb7bbb8, steel = 0x7d8284, beech = 0xb08a58, leather = 0x6a3f2a, white = 0xdcd8cc, red = 0xa8322a, hide = 0x2b2f36;
const towels = [0xd8d6cc, 0xd8d6cc, 0x8aa0a8, 0xb8b0a0];

export const GYMMODELS = {
  // a wire trolley of basketballs, two rows of them, on castors
  gymrack(w, d, h, r, box, rod) {
    const X = w / 2 - .04, Z = .2;
    for (const s of pair) for (const t of pair) { rod(s * X, h / 2 + .03, t * Z, .03, h - .08, steel); box(s * X, .04, t * Z, .05, .08, .08, rubber); }
    for (const y of [.3, .66, h - .03]) for (const t of pair) rod(0, y, t * Z, .022, 2 * X, chrome, PI / 2, PI / 2);
    for (const y of [.3, .66]) for (const t of pair) rod(0, y - .09, t * .07, .018, 2 * X, steel, PI / 2, PI / 2);
    const n = Math.floor((w - .1) / .25);
    for (const y of [.31, .67]) for (let k = 0; k < n; k++) if (r() < .84) box((k + .5 - n / 2) * .25, y + .08, 0, .24, .24, .24, r.pick([0xb35a26, 0xb35a26, 0x9c4a20]), BASKET, r.range(-PI, PI), r.range(-PI, PI), 2);
  },
  // gymnasium benches put away one on another, every other one on its back
  gymstack(w, d, h, r, box) {
    const n = Math.max(2, Math.round(h / .34)), p = h / n;
    for (const z of d > .7 ? [-d / 4, d / 4] : [0]) {
      for (let k = 0; k < n; k++) {
        const x = r.range(-.03, .03), y = k * p, up = k % 2 === 1;
        box(x, y + (up ? .03 : p - .04), z, w - .08, .055, .26, beech, WOOD);
        for (const s of pair) {
          box(x + s * (w / 2 - .22), y + p / 2 - .01, z, .05, p - .08, .22, 0x44484a, METAL);
          box(x + s * (w / 2 - .22), y + (up ? p - .03 : .025), z, .08, .03, .3, 0x44484a, METAL);
        }
        box(x, y + (up ? .1 : p - .11), z, w - .42, .07, .03, 0x8f6c42, WOOD);
      }
    }
  },
  // a pommel horse, its leather worn pale, on two splayed legs
  gymhorse(w, d, h, r, box, rod) {
    const y = h - .28;
    box(0, y, 0, 1.3, .26, .36, leather, FABRIC); box(0, y + .14, 0, 1.22, .03, .3, 0x84573a, FABRIC);
    for (const s of pair) {
      box(s * .65, y, 0, .1, .22, .3, leather, FABRIC);
      rod(s * .2, h - .02, 0, .04, .2, 0xc7b58f, PI / 2); for (const t of pair) rod(s * .2, h - .08, t * .1, .034, .12, 0xc7b58f);
      for (const t of pair) box(s * .52, (y - .12) / 2, t * .22, .065, y - .1, .065, 0x3a3f42, METAL, 0, -t * .18);
      box(s * .52, .025, 0, .14, .05, .66, 0x3a3f42, METAL); box(s * .52, y - .17, 0, .1, .1, .22, 0x3a3f42, METAL);
    }
  },
  // a canvas bin on a steel frame, heaped with towels
  gymbin(w, d, h, r, box, rod) {
    const c = r.pick([0x8a8468, 0x4a5a6a, 0x8a8468]), X = w / 2 - .12, Z = d / 2 - .14, top = h - .14;
    box(0, (top + .18) / 2, 0, 2 * X - .04, top - .2, 2 * Z - .04, c, FABRIC);
    for (const s of pair) for (const t of pair) { rod(s * X, top / 2 + .05, t * Z, .03, top - .06, steel); box(s * X, .045, t * Z, .06, .09, .08, rubber); }
    for (const t of pair) { rod(0, top, t * Z, .032, 2 * X + .03, chrome, PI / 2, PI / 2); rod(t * X, top, 0, .032, 2 * Z + .03, chrome, PI / 2); }
    for (let k = r.int(5, 9); k > 0; k--) box(r.range(-X, X) * .7, top - .01 + r.range(0, .08), r.range(-Z, Z) * .6, r.range(.2, .4), r.range(.05, .09), r.range(.18, .3), r.pick(towels), FABRIC, r.range(-PI, PI), r.range(-.25, .25));
    if (r() < .5) box(X - .02, top - .2, 0, .06, .42, .28, r.pick(towels), FABRIC, 0, 0, false);
  },
  // a floor scrubber somebody walked behind: tank, brush, a squeegee trailing and a handle
  gymscrub(w, d, h, r, box, rod) {
    const c = r.pick([0xc89a20, 0x2f6a9a, 0x8a8f8c]);
    rod(0, .09, .34, .56, .12, ink); rod(0, .035, .34, .5, .05, 0x6a3a2a);
    box(0, .42, .1, .48, .54, .66, c); box(0, .72, .08, .4, .1, .5, 0x3a3f42); rod(.12, .79, .2, .12, .05, ink);
    for (const s of pair) rod(s * .27, .12, -.12, .24, .07, rubber, PI / 2, PI / 2);
    box(0, .03, -.46, .76, .04, .08, rubber); box(0, .08, -.45, .68, .06, .05, chrome, METAL); for (const s of pair) rod(s * .14, .16, -.36, .03, .26, steel, 1);
    for (const s of pair) box(s * .19, .85, -.33, .032, .48, .032, ink, METAL, 0, -.45);
    rod(0, 1.06, -.44, .04, .48, rubber, PI / 2, PI / 2); box(0, .96, -.36, .18, .1, .08, ink);
  },
  // the couch in the first aid room, with its roll of paper
  gymcouch(w, d, h, r, box, rod) {
    const c = r.pick([0x2f4a5c, hide, 0x4a5c3a]);
    for (const s of pair) for (const t of pair) rod(s * (w / 2 - .16), (h - .14) / 2, t * (d / 2 - .22), .045, h - .14);
    for (const t of pair) rod(0, .22, t * (d / 2 - .22), .03, w - .36, steel, PI / 2, PI / 2);
    box(-.2, h - .07, 0, w - .55, .12, d - .26, c, FABRIC); box(w / 2 - .34, h + .03, 0, .46, .11, d - .26, c, FABRIC, 0, 0, false, [0, 0, Math.sin(.17), Math.cos(.17)]);
    box(-.2, h - .006, 0, w - .6, .004, .5, white); rod(-w / 2 + .09, h - .02, 0, .15, .56, white, PI / 2); box(-w / 2 + .14, h - .09, 0, .06, .16, .6, chrome, METAL);
  },

  // ---- on the walls
  // a scoreboard that is not on: blank windows where the figures were, and rows of dead lamps
  gymboard(w, d, h, r, box, rod) {
    const z = -d / 2 + .06;
    box(0, h / 2, z, w, h, .1, 0x17191c, METAL);
    for (const s of pair) { box(0, h / 2 + s * (h / 2), z + .012, w + .04, .045, .13, steel, METAL); box(s * w / 2, h / 2, z + .012, .045, h, .13, steel, METAL); }
    for (const s of pair) {
      for (const k of [0, 1]) box(s * (w * .3 + (k - .5) * .24), h * .62, z + .054, .2, .36, .012, 0x2b2e30);
      for (let k = 0; k < 5; k++) rod(s * (w * .1 + k * .12), h * .17, z + .056, .06, .016, 0x3a2524, PI / 2);
    }
    box(0, h * .66, z + .054, .38, .22, .012, 0x2b2e30); for (const s of pair) rod(0, h * .42 + s * .05, z + .056, .045, .016, 0x3a3524, PI / 2);
  },
  // a white box with a green cross
  gymaid(w, d, h, r, box) {
    const z = -d / 2 + .08;
    box(0, h / 2, z, .46, .38, .15, white, METAL); box(0, h / 2, z + .078, .43, .35, .008, 0xe8e5da);
    box(0, h / 2, z + .085, .2, .066, .006, 0x2f7a45); box(0, h / 2, z + .087, .066, .2, .006, 0x2f7a45); box(.18, h / 2, z + .09, .02, .07, .02, steel, METAL);
    if (r() < .25) box(-.23, h / 2, z + .2, .02, .36, .28, white, METAL, -.9);   // (left open)
  },
  // a stretcher on two brackets
  gymstretcher(w, d, h, r, box, rod) {
    const z = -d / 2 + .15, L = Math.min(w - .1, 2.2);
    for (const s of pair) { rod(0, h / 2 + s * .25, z, .035, L, 0xc7b58f, PI / 2, PI / 2); for (const t of pair) rod(t * (L / 2 - .06), h / 2 + s * .25, z, .046, .13, rubber, PI / 2, PI / 2); }
    box(0, h / 2, z, L - .4, .5, .016, 0x4a5a3c, FABRIC);
    for (const s of pair) { box(s * L * .27, h / 2, z - .07, .05, .58, .14, steel, METAL); box(s * L * .27, h / 2 - .29, z + .05, .05, .03, .14, steel, METAL); box(s * L * .2, h / 2, z + .012, .05, .52, .012, hide, FABRIC); }
  },
  // a hose on its reel, red
  gymhose(w, d, h, r, box, rod) {
    const z = -d / 2;
    rod(0, .36, z + .05, .56, .05, red, PI / 2); rod(0, .36, z + .11, .48, .08, 0x23262a, PI / 2); rod(0, .36, z + .12, .34, .09, 0x34383c, PI / 2); rod(0, .36, z + .16, .5, .022, red, PI / 2); rod(0, .36, z + .18, .1, .04, chrome, PI / 2);
    rod(.26, .2, z + .09, .045, .34, 0x23262a); rod(.26, 0, z + .09, .06, .09, 0xb29862); rod(-.3, .8, z + .05, .05, .62, red); box(-.3, .58, z + .06, .1, .1, .1, red, METAL);
  },
  // an extinguisher on its hook, and over it a red square with nothing on it
  gymext(w, d, h, r, box, rod) {
    const z = -d / 2 + .11;
    rod(0, .3, z, .17, .5, red); box(0, .58, z, .12, .08, .12, red, METAL, 0, 0, true); rod(0, .65, z, .045, .07, ink); box(.02, .69, z + .03, .03, .022, .12, ink); box(-.07, .5, z + .06, .03, .34, .03, rubber, 0, 0, 0);
    box(0, .5, z - .09, .06, .2, .04, steel, METAL); box(0, h - .12, -d / 2 + .006, .24, .24, .008, red);
    box(0, h - .12, -d / 2 + .012, .05, .13, .006, white);
  },
  // conduits along a wall, a box where they part, and here and there a way down to a switch. h: from the floor to the upper one
  gymrun(w, d, h, r, box, rod) {
    const z = -d / 2;
    for (const [y, D, c] of [[h, .045, 0x9a9e9a], [h - .09, .03, 0x6d7274]]) rod(0, y, z + .035, D, w, c, PI / 2, PI / 2);
    for (let x = -w / 2 + .25; x < w / 2; x += .9) { box(x, h - .045, z + .012, .03, .17, .02, steel, METAL); }
    for (let x = -w / 2 + .7; x < w / 2 - .3; x += r.range(1.3, 2.6)) {
      const q = r();
      box(x, h - .03, z + .05, .2, .2, .09, q < .2 ? 0xb59a35 : 0x8d9290, METAL); for (const s of pair) for (const t of pair) rod(x + s * .07, h - .03 + t * .07, z + .098, .016, .008, ink, PI / 2);
      if (q > .55) { const low = 1.3; rod(x, (h + low) / 2 - .06, z + .03, .026, h - low - .1, 0x9a9e9a); box(x, low, z + .04, .12, .15, .07, 0xb9bbb2, METAL); box(x, low + .012, z + .082, .035, .06, .018, r() < .5 ? ink : red); }
    }
  },
  // a cabinet of fuses, its conduits going up out of it to h
  gymfuses(w, d, h, r, box, rod) {
    const z = -d / 2 + .09, c = r.pick([0x8d9290, 0x8d9290, 0x6d7a6a]);
    box(0, 1.35, z, .72, .9, .17, c, METAL); box(-.18, 1.35, z + .089, .34, .84, .008, 0x9aa09c, METAL); box(.18, 1.35, z + .089, .34, .84, .008, 0x9aa09c, METAL);
    for (const s of pair) { box(s * .03, 1.35, z + .1, .025, .12, .02, ink, METAL); for (const t of pair) box(s * .345, 1.35 + t * .3, z + .095, .02, .08, .02, steel, METAL); }
    box(.19, 1.62, z + .098, .12, .1, .006, 0xd4aa1c); box(.19, 1.62, z + .103, .014, .06, .004, ink, 0, 0, 0);
    for (let k = -2; k <= 2; k++) rod(k * .12, (h + 1.8) / 2, z - .04, k % 2 ? .03 : .045, h - 1.8, 0x9a9e9a);
    box(0, 1.84, z - .02, .7, .08, .14, steel, METAL);
  },
  // two pipes up a wall, with a wheel on one and a dial on the other. h: how high they go
  gymvalves(w, d, h, r, box, rod) {
    const z = -d / 2 + .09;
    for (const [x, c] of [[-.2, 0x7c4a3a], [.2, 0x52707a]]) { rod(x, h / 2, z, .11, h, c); for (const y of [.25, h - .3]) box(x, y, z - .05, .15, .05, .09, steel, METAL); for (const y of [.62, h * .7]) rod(x, y, z, .14, .07, steel); }
    rod(-.2, 1.15, z + .1, .035, .14, steel, PI / 2); rod(-.2, 1.15, z + .18, .24, .028, red, PI / 2); rod(-.2, 1.15, z + .19, .08, .02, ink, PI / 2);
    rod(.2, 1.4, z + .08, .03, .08, chrome, PI / 2); rod(.2, 1.4, z + .13, .17, .05, chrome, PI / 2); rod(.2, 1.4, z + .158, .14, .008, white, PI / 2); box(.22, 1.42, z + .165, .06, .008, .003, ink);
  },
  // a square duct under the ceiling, in lengths. h: its own depth
  gymduct(w, d, h, r, box) {
    const c = 0x9aa0a2, n = Math.max(1, Math.round(w / 1.1)), L = w / n, z = -d / 2 + .24;
    for (let k = 0; k < n; k++) { const x = -w / 2 + (k + .5) * L; box(x, h / 2, z, L - .02, h - .04, .44, c, METAL); box(x + L / 2 - .02, h / 2, z, .035, h, .48, steel, METAL); if (r() < .3) box(x, h / 2, z + .225, .34, h * .6, .012, ink, METAL); }
  },
  // shapes painted on a wall through a stencil, one kind of them all the way along
  gymstencil(w, d, h, r, box, rod) {
    const z = -d / 2 + .004, c = r.pick([0xc89a20, 0x2f5a86, red, 0x2f6a48, 0x23272a]), kind = r.int(0, 3), n = Math.max(1, Math.round(w / .7)), D = Math.min(h, .5);
    for (let k = 0; k < n; k++) {
      const x = (k + .5 - n / 2) * (w / n), y = h / 2;
      if (kind === 0) { rod(x, y, z, D * .8, .006, c, PI / 2); rod(x, y, z + .004, D * .4, .004, white, PI / 2); }
      else if (kind === 1) for (const s of pair) box(x, y + s * D * .17, z, D * .62, D * .16, .006, c, 0, 0, 0, false, [0, 0, -s * Math.sin(PI / 8), Math.cos(PI / 8)]);
      else if (kind === 2) box(x, y, z, D * .24, D * 1.1, .006, k % 2 ? c : ink, 0, 0, 0, false, [0, 0, -Math.sin(PI / 8), Math.cos(PI / 8)]);
      else box(x, y, z, D * .55, D * .55, .006, c, 0, 0, 0, false, [0, 0, Math.sin(PI / 8), Math.cos(PI / 8)]);
    }
    if (kind === 1 && r() < .6) box(0, h / 2 - D * .55, z, w, .07, .005, c);
  },
  // over the pins: the painted boards that hide what put them up. One to a lane, big shapes and nothing else
  gymmask0(w, d, h, r, box, rod) { mask(0, w, d, h, r, box, rod); },
  gymmask1(w, d, h, r, box, rod) { mask(1, w, d, h, r, box, rod); },
  gymmask2(w, d, h, r, box, rod) { mask(2, w, d, h, r, box, rod); },
  gymmask3(w, d, h, r, box, rod) { mask(3, w, d, h, r, box, rod); },
};
// (the colours are the alley's, what is painted the lane's)
function mask(kind, w, d, h, r, box, rod) {
    const z = -d / 2 + .02, [ground, a, b] = [[0x23345c, 0xc8502c, 0xd8b445], [0x4a2244, 0x3a8a8a, 0xd8cfb4], [0x1e4a48, 0xd8b445, 0xb8402f], [0x7a2620, 0xd8cfb4, 0x26324c]][kind];
    box(0, h / 2, z, w - .03, h - .04, .03, ground);
    for (const s of pair) box(0, h / 2 + s * (h / 2 - .06), z + .02, w - .03, .07, .012, steel, METAL);
    const q = r.int(0, 3), m = Math.min(h * .72, w * .7);
    if (q === 0) { rod(0, h / 2, z + .018, m, .008, a, PI / 2); rod(0, h / 2, z + .024, m * .62, .008, b, PI / 2); rod(0, h / 2, z + .03, m * .26, .008, ground, PI / 2); }
    else if (q === 1) for (let k = -1; k <= 1; k++) box(k * w * .24, h / 2, z + .019, w * .13, h * .7, .006, k ? a : b, 0, 0, 0, false, [0, 0, -Math.sin(.22), Math.cos(.22)]);
    else if (q === 2) { box(0, h / 2, z + .019, m * .7, m * .7, .006, a, 0, 0, 0, false, [0, 0, Math.sin(PI / 8), Math.cos(PI / 8)]); rod(0, h / 2, z + .026, m * .42, .008, b, PI / 2); }
    else for (let k = 0; k < 3; k++) box(0, h * (.3 + k * .2), z + .019, w * (.8 - k * .22), h * .11, .006, k % 2 ? b : a);
}
