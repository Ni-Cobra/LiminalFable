// What else there is in the sports centre (level 3), in the manner of models.js, which calls these for the names it does not know itself.
// Some stand on the floor; the others hang on a wall, whose plane is at z = -d / 2 (arch-sports.js, `hang`). Nothing has writing on it.
const WOOD = 1, METAL = 2, FABRIC = 3, OPAL = 4, BASKET = 21;   // (BASKET: how a basketball is drawn, materials.js)
const PI = Math.PI, pair = [-1, 1];
const ink = 0x202326, rubber = 0x141519, chrome = 0xb7bbb8, steel = 0x7d8284, beech = 0xb08a58, leather = 0x6a3f2a, white = 0xdcd8cc, red = 0xa8322a, hide = 0x2b2f36;
const towels = [0xd8d6cc, 0xd8d6cc, 0x8aa0a8, 0xb8b0a0];

export const GYMMODELS = {
  // ---- on the walls
  // a scoreboard that is not on: blank windows where the figures were, and rows of dead lamps
  gymboard(w, d, h, r, box, rod) {
    const z = -d / 2 + .06;
    box(0, h / 2, z, w, h, .1, 0x17191c, METAL);
    for (const s of pair) { box(0, h / 2 + s * (h / 2), z + .012, w + .04, .045, .13, steel, METAL); box(s * w / 2, h / 2, z + .0105, .045, h - .004, .127, steel, METAL); }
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
    for (let k = -2; k <= 2; k++) rod(k * .12, (h + 1.803) / 2, z - .04, k % 2 ? .03 : .045, h - 1.803, 0x9a9e9a);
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
