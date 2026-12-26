// The ordinary things of an office, a swimming bath and a shopping mall that have been left in them (extras.js puts them there). The
// same recipes as in models.js: metres, the origin on the floor in the middle of the place, +z into the room; what hangs on a wall has
// the wall at -d / 2. Nothing on any of them can be read.
const WOOD = 1, METAL = 2, FABRIC = 3, OPAL = 4, GLASS = 5, LEAF = 6;
const pair = [-1, 1], PI = Math.PI;
const ink = 0x242729, rubber = 0x141519, chrome = 0xb7bbb8, brass = 0xb29862, steel = 0x8d9391, paper = 0xe6dfc9, enamel = 0xd4cfc0;
const card = [0xb79470, 0xa67d55, 0x9b7856, 0xc3a17b];

// a castor: a fork and a wheel
const castor = (box, rod, x, z, D = .09) => {
  box(x, D + .02, z, .05, .05, .05, steel, METAL);
  rod(x, D / 2, z, D, .035, rubber, PI / 2, PI / 2);
};
// a bar from (x0, y0, z0) to (x1, y1, z1)
const bar = (rod, x0, y0, z0, x1, y1, z1, D, c = chrome) => {
  const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, l = Math.hypot(dx, dy, dz), flat = Math.hypot(dx, dz);
  rod((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, D, l, c, Math.atan2(flat, dy), flat > 1e-6 ? Math.atan2(dx, dz) : 0);
};

export const LIVED = {
  // ---------------------------------------------------------------- the offices
  watercooler(w, d, h, r, box, rod) {
    const body = r.pick([0xd9d6cb, 0xc9ccc9, 0xb9b6aa]);
    box(0, .49, -.02, .33, .94, .34, body);
    box(0, .03, -.02, .3, .06, .3, ink);
    box(0, .975, -.02, .35, .04, .36, body);
    // the recess, its grey tray and two taps
    box(0, .72, .148, .25, .24, .014, 0x2b2d2e);
    box(0, .6, .182, .24, .022, .075, steel, METAL);
    for (let k = -3; k <= 3; k++) box(k * .03, .613, .182, .007, .004, .065, ink);
    for (const s of pair) { rod(s * .06, .79, .17, .03, .06, chrome, PI / 2); box(s * .06, .815, .19, .045, .03, .04, s < 0 ? 0x9c2e28 : 0x2a5d8c); rod(s * .06, .755, .19, .016, .04, chrome); }
    for (let k = 0; k < 6; k++) box(0, .17 + k * .025, .152, .22, .009, .006, ink);
    // the bottle, neck down, of blue plastic, paler above what is left in it
    const full = r.range(.15, .85), level = 1.11 + .37 * full, empty = 0xa9c6d2, water = 0x5d8ba6;
    rod(0, 1.02, -.02, .11, .06, empty);
    box(0, 1.075, -.02, .2, .06, .2, water, 0, 0, 0, true);
    box(0, (1.1 + level) / 2, -.02, .29, level - 1.1, .29, water, 0, 0, 0, true);
    box(0, (level + 1.47) / 2, -.02, .29, 1.47 - level, .29, empty, 0, 0, 0, true);
    for (const y of [1.18, 1.29, 1.4]) box(0, y, -.02, .302, .016, .302, y < level ? 0x6c99b2 : 0xbcd4de, 0, 0, 0, true);
    box(0, 1.485, -.02, .25, .03, .25, empty, 0, 0, 0, true);
    // a sleeve of paper cups on the side, and one that was dropped
    rod(.205, .8, -.02, .085, .3, paper);
    box(.19, .93, -.02, .05, .03, .09, ink);
    if (r() < .6) rod(r.range(-.2, .2), .035, r.range(.22, .3), .068, .09, paper, PI / 2, r.range(-3, 3));
  },
  whiteboard(w, d, h, r, box, rod) {
    const W = w - .2, y0 = h - 1.2, cy = y0 + .56, pen = [0x243c6a, 0x8c2f28, 0x2c5e40, 0x1c1d1f];
    for (const s of pair) {
      box(s * (W / 2 + .04), h / 2 - .02, 0, .045, h - .16, .045, steel, METAL);
      box(s * (W / 2 + .04), .14, 0, .05, .045, d - .06, steel, METAL);
      for (const t of pair) castor(box, rod, s * (W / 2 + .04), t * (d / 2 - .07));
    }
    bar(rod, -W / 2, .35, 0, W / 2, .35, 0, .03, steel);
    box(0, cy, 0, W, 1.12, .022, 0xe9ebe6);
    for (const s of pair) { box(0, cy + s * .56, .004, W + .02, .03, .038, chrome, METAL); box(s * W / 2, cy, .004, .03, 1.12, .038, chrome, METAL); }
    box(0, y0 - .02, .045, W - .1, .022, .075, chrome, METAL);
    for (let k = r.int(1, 4); k > 0; k--) { const x = r.range(-.4, .4) * W; rod(x, y0 + .004, .055, .022, .12, 0xd9d8d0, PI / 2, PI / 2 + r.range(-.2, .2)); rod(x + .07, y0 + .004, .055, .023, .025, r.pick(pen), PI / 2, PI / 2); }
    if (r() < .6) box(r.range(-.3, .3) * W, y0 + .016, .045, .14, .045, .05, 0x3a3d40);
    // what was wiped off it: broad arcs of grey where the cloth went, and a corner nobody reached
    for (let k = r.int(7, 14); k > 0; k--) { const a = r.range(-.5, .5); box(r.range(-.3, .3) * W, cy + r.range(-.33, .33), .0115 + k * .00012, r.range(.18, .42), r.range(.04, .11), .0008, r.pick([0xe0e3df, 0xe3e5df, 0xdde1e2]), 0, 0, 0, false, [0, 0, Math.sin(a / 2), Math.cos(a / 2)]); }
    if (r() < .7) for (let k = 0; k < 4; k++) box(W * .34 + r.range(-.05, .05), cy + .4 - k * .06, .014, r.range(.1, .26), .009, .0008, k < 3 ? 0x4a5f86 : 0x8c5a54);
  },
  coatstand(w, d, h, r, box, rod) {
    const wood = r.pick([0x634331, 0x2f2a27, 0x956844]), t = h - .06;
    for (let k = 0; k < 4; k++) { const a = k * PI / 2 + .3; bar(rod, 0, .14, 0, .23 * Math.sin(a), .02, .23 * Math.cos(a), .035, wood); }
    rod(0, t / 2 + .08, 0, .042, t - .1, wood);
    rod(0, t + .03, 0, .07, .06, wood);
    for (let k = 0; k < 6; k++) { const a = k * PI / 3, y = t - .06 - (k & 1) * .12, x = Math.sin(a) * .15, z = Math.cos(a) * .15; bar(rod, 0, y - .07, 0, x, y, z, .018, wood); box(x, y + .012, z, .03, .03, .03, wood, WOOD, 0, 0, true); }
    if (r() < .65) {   // somebody's coat, still on it
      const c = r.pick([0x3a3d40, 0x6b5a44, 0x2e3a4c, 0x55302c]), a = r.int(0, 5) * PI / 3, x = Math.sin(a) * .11, z = Math.cos(a) * .11, y = t - .14;
      const part = (u, v, t2, W, H, D, roll) => box(x + u * Math.cos(a) + t2 * Math.sin(a), v, z - u * Math.sin(a) + t2 * Math.cos(a), W, H, D, c, FABRIC, a, 0, roll);
      part(0, y - .09, .02, .3, .16, .1); part(0, y - .42, .035, .34, .56, .11); part(0, y - .75, .04, .38, .14, .12);
      for (const s of pair) part(s * .19, y - .38, .02, .09, .6, .09);
      part(0, y + .01, .03, .15, .06, .07);
    } else if (r() < .5) rod(.1, t - .1, 0, .22, .09, 0x4a4238);   // only a hat
  },
  copieropen(w, d, h, r, box, rod) {   // its lid up, the glass bare, a drawer pulled out
    const c = r.pick([0x807d72, 0x8b8d8a, 0x6e6a62]);
    box(0, .41, 0, .8, .82, .76, c);
    for (let k = 0; k < 3; k++) { const out = k === 1 && r() < .7 ? .2 : 0; box(0, .17 + k * .2, .38 + out, .72, .17, .025, enamel); box(0, .22 + k * .2, .395 + out, .2, .025, .012, ink); if (out) { box(0, .11 + k * .2, .38 + out / 2, .7, .02, out, c); for (const s of pair) box(s * .345, .17 + k * .2, .38 + out / 2, .012, .12, out, c); box(0, .14 + k * .2, .4, .24, .02, .3, paper); } }
    box(0, .88, 0, .92, .12, .84, enamel);
    box(-.06, .945, -.05, .6, .012, .46, 0x233035, METAL);
    for (const s of pair) box(-.06 + s * .31, .95, -.05, .02, .016, .48, ink);
    // the lid, up on its hinge at the back
    const a = r.range(1.1, 1.5), L = .5, y = .97 + Math.sin(a) * L / 2, z = -.31 + Math.cos(a) * L / 2;
    box(-.06, y, z, .64, .05, L, enamel, 0, 0, -a);
    box(-.06, y - Math.cos(a) * .028, z + Math.sin(a) * .028, .57, .008, .44, 0xe9e8e0, 0, 0, -a);
    box(.34, .955, .2, .2, .03, .2, ink, 0, 0, .1);
    for (let k = 0; k < 6; k++) box(.29 + (k % 3) * .045, .975, .19 + (k >> 1) * .03, .03, .012, .022, k === 5 ? 0x627560 : enamel);
    box(-.5, .8, .02, .16, .02, .4, ink);
    for (let k = r.int(2, 6); k > 0; k--) box(-.5 + r.range(-.02, .02), .815 + k * .0025, .02, .14, .002, .3, paper, 0, r.range(-.15, .15));
    for (let k = r.int(0, 3); k > 0; k--) box(r.range(-.4, .4), .004 + k * .001, r.range(.45, .6), .21, .002, .297, paper, 0, r.range(-3, 3));
  },
  binders(w, d, h, r, box) {   // off a shelf that is not there
    const cover = [0x2b3a55, 0x6e2a28, 0x1f2224, 0x3f5445, 0x8d8a80, 0xb58a2c];
    let pile = 0;
    for (let k = r.int(5, 9); k > 0; k--) {
      const c = r.pick(cover), x = r.range(-.32, .32), z = r.range(-.32, .32), a = r.range(-3.1, 3.1), y = pile > 0 && r() < .25 ? .1 : .036;
      for (const s of pair) box(x, y + s * .03, z, .265, .007, .315, c, 0, a);
      box(x, y, z, .245, .052, .29, paper, 0, a);
      box(x - .13 * Math.cos(a), y, z + .13 * Math.sin(a), .012, .067, .315, c, 0, a);
      box(x - .138 * Math.cos(a), y, z + .138 * Math.sin(a), .002, .04, .11, paper, 0, a);
      pile++;
    }
    for (let k = r.int(2, 6); k > 0; k--) box(r.range(-.42, .42), .003 + k * .0008, r.range(-.42, .42), .21, .0016, .297, r.pick([paper, 0xe9e6da]), 0, r.range(-3, 3));
  },
  partitions(w, d, h, r, box, rod) {   // screens off their desks, folded against one another and not put away
    const c = r.pick([0x6b7a86, 0x8a7a5c, 0x6c7a68, 0x7c5c54]), n = 4, L = (w - .14) / n / Math.cos(.38);
    for (let k = 0; k < n; k++) {
      const a = k & 1 ? .38 : -.38, x = (k - (n - 1) / 2) * (w - .14) / n;
      box(x, h / 2 + .045, 0, L - .03, h - .11, .035, c, FABRIC, a);
      for (const s of pair) { box(x + s * Math.cos(a) * (L / 2 - .015), h / 2 + .03, -s * Math.sin(a) * (L / 2 - .015), .028, h - .06, .045, steel, METAL, a); }
      box(x, h - .012, 0, L, .024, .046, steel, METAL, a);
      box(x, .09, 0, L, .024, .046, steel, METAL, a);
      if (!(k & 1)) box(x, .02, 0, .06, .04, .34, ink, METAL, a);
    }
  },
  posttrolley(w, d, h, r, box, rod) {   // the round was never finished
    const W = w / 2 - .14, D = d / 2 - .24;
    for (const s of pair) for (const t of pair) { rod(s * W, .53, t * D, .025, .84, chrome); castor(box, rod, s * W, t * D, .11); }
    bar(rod, -W, .98, -D, W, .98, -D, .03, ink);
    for (const y of [.3, .78]) {
      box(0, y, 0, 2 * W, .018, 2 * D, steel, METAL);
      for (const s of pair) { bar(rod, s * W, y + .11, -D, s * W, y + .11, D, .012); bar(rod, -W, y + .11, s * D, W, y + .11, s * D, .012); }
      for (let x = -W + .09; x < W - .06;) {
        const span = r.range(.1, .2);
        if (r() < .75) {
          if (r() < .35) box(x + span / 2, y + .045 + r.range(0, .03), 0, span - .02, .07, 2 * D - .08, r.pick([0x9b7856, 0x8d8a80]), 0, r.range(-.1, .1));
          else for (let k = r.int(3, 9); k > 0; k--) box(x + span / 2 + r.range(-.012, .012), y + .012 + k * .012, r.range(-.03, .03), span - .02, .01, 2 * D - .1, r.pick([paper, 0xc9b488, 0xe9e6da]), 0, r.range(-.12, .12));
        }
        x += span;
      }
    }
  },
  deadplant(w, d, h, r, box, rod) {
    const pot = r.pick([0x8c5a42, 0x6e6a62, 0xb9b3a2]), H = Math.min(h, 1.2);
    rod(0, .15, 0, .28, .3, pot); rod(0, .31, 0, .32, .035, pot); box(0, .33, 0, .27, .008, .27, 0x2c2218, 0, 0, 0, true);
    for (let k = r.int(3, 5); k > 0; k--) {
      const a = r.range(-PI, PI), lean = r.range(.05, .4), L = r.range(.3, H - .38), x = Math.sin(a) * lean * L, z = Math.cos(a) * lean * L;
      bar(rod, 0, .32, 0, x, .32 + L, z, .016, 0x5c4730);
      // what is left of its leaves hangs straight down
      for (let j = r.int(1, 4); j > 0; j--) { const t = r.range(.5, 1), l = r.range(.08, .2); box(x * t + r.range(-.03, .03), .32 + L * t - l / 2, z * t + r.range(-.03, .03), .05, l, .006, r.pick([0x77602e, 0x6a4a24, 0x8a7438]), 0, r.range(-PI, PI), r.range(-.3, .3)); }
    }
    for (let k = r.int(4, 10); k > 0; k--) box(r.range(-.3, .3), .006 + k * .001, r.range(-.3, .3), .09, .004, .045, r.pick([0x77602e, 0x6a4a24, 0x8a7438]), 0, r.range(-3, 3));
  },
  tilestack(w, d, h, r, box) {   // ceiling tiles taken down to get at something, and left
    const n = r.int(6, 12), c = [0xcfcabb, 0xbfb8a4, 0xc6c2b4];
    for (let k = 0; k < n; k++) box(r.range(-.03, .03) - .08, .012 + k * .022, r.range(-.03, .03), .6, .018, .6, r.pick(c), 0, r.range(-.06, .06));
    if (r() < .7) { const a = .2; box(.31, .29, 0, .018, .59, .59, c[0], 0, 0, 0, false, [0, 0, Math.sin(a / 2), Math.cos(a / 2)]); }
    for (let k = r.int(1, 4); k > 0; k--) box(r.range(-.4, .4), .008 + k * .003, r.range(.32, .44), r.range(.08, .22), .016, r.range(.06, .14), r.pick(c), 0, r.range(-3, 3));
    if (r() < .5) for (let k = 0; k < 3; k++) box(-.1 + k * .03, .012 + n * .022 + .012, .1 - k * .1, .9, .022, .028, chrome, METAL, r.range(-.2, .2));
  },
  paintpots(w, d, h, r, box, rod) {   // the second coat
    const c = r.pick([0xd8d0b4, 0xb7c4b0, 0xc9b9a2, 0xaab8c4]);
    box(0, .002, 0, w - .1, .003, d - .14, 0xb5ab90, FABRIC, r.range(-.1, .1));
    for (let k = r.int(2, 4); k > 0; k--) {
      const x = r.range(-.3, .02), z = r.range(-.28, .28);
      rod(x, .1, z, .2, .19, steel); rod(x, .198, z, .207, .012);
      if (r() < .7) { box(x, .2, z, .17, .006, .17, c, 0, 0, 0, true); box(x + .098, .15, z, .006, .1, .05, c); }
      bar(rod, x - .1, .2, z, x, .25, z + .02, .006); bar(rod, x, .25, z + .02, x + .1, .2, z, .006);
    }
    // the tray, the roller in it and its handle over the edge
    box(.24, .02, .04, .26, .02, .34, ink); box(.24, .033, -.04, .23, .004, .16, c);
    rod(.24, .06, .02, .07, .2, c, PI / 2, PI / 2);
    bar(rod, .35, .06, .02, .35, .09, .18, .008); bar(rod, .35, .09, .18, .24, .09, .2, .008); bar(rod, .24, .09, .2, .24, .05, .38, .022, 0x8c3a2c);
    for (let k = r.int(3, 9); k > 0; k--) box(r.range(-.4, .4), .0045 + k * .0002, r.range(-.36, .36), r.range(.02, .08), .001, r.range(.02, .06), c, 0, r.range(-3, 3));
  },
  archive(w, d, h, r, box) {   // boxes of files, stacked as high as somebody cared to
    const n = Math.max(1, Math.round(w / .44)), c = r.pick(card);
    for (let i = 0; i < n; i++) {
      const x = (i + .5) * w / n - w / 2, top = Math.max(1, Math.min(r.int(1, 4), Math.round(h / .29)));
      for (let k = 0; k < (i ? top : Math.round(h / .29)); k++) {
        const y = .14 + k * .29, a = r.range(-.09, .09), u = x + r.range(-.015, .015), W = w / n - .045;
        box(u, y, 0, W, .27, .38, r() < .8 ? c : r.pick(card), 0, a);
        box(u, y + .12, 0, W + .014, .045, .395, c, 0, a);
        box(u + .19 * Math.sin(a), y - .01, .192 * Math.cos(a), .14, .08, .002, paper, 0, a);
        box(u + .19 * Math.sin(a), y + .06, .192 * Math.cos(a), .09, .028, .004, 0x3a2c1c, 0, a);
      }
    }
  },
  // ---------------------------------------------------------------- the baths
  drinkfountain(w, d, h, r, box, rod) {
    const z = -d / 2;
    box(0, .42, z + .15, .2, .84, .2, 0x9ea4a2, METAL);
    box(0, .02, z + .16, .3, .04, .28, steel, METAL);
    box(0, .88, z + .19, .36, .09, .34, 0xb4bab8, METAL);
    box(0, .928, z + .2, .28, .012, .25, 0x5f6665, METAL);
    for (const s of pair) box(s * .165, .94, z + .19, .03, .03, .34, 0xb4bab8, METAL);
    box(0, .94, z + .345, .36, .03, .03, 0xb4bab8, METAL);
    box(0, .935, z + .2, .035, .006, .035, ink, 0, 0, 0, true);
    rod(.09, .965, z + .09, .03, .08); rod(.06, 1.0, z + .11, .016, .07, chrome, PI / 2, -1.0);
    box(-.1, .955, z + .08, .05, .03, .05, chrome, METAL);
    box(0, 1.14, z + .006, .46, .36, .012, 0xc8cbc4);
  },
  laundrycart(w, d, h, r, box, rod) {
    const c = r.pick([0xb8ae94, 0x8f9a98, 0x6f7f94]), W = w - .26, D = d - .36, top = h - .06;
    for (const s of pair) for (const t of pair) { rod(s * W / 2, (top + .14) / 2, t * D / 2, .026, top - .14, chrome); castor(box, rod, s * (W / 2 - .02), t * (D / 2 - .02), .1); }
    for (const y of [.18, top]) for (const s of pair) { bar(rod, s * W / 2, y, -D / 2, s * W / 2, y, D / 2, .028); bar(rod, -W / 2, y, s * D / 2, W / 2, y, s * D / 2, .028); }
    box(0, .22, 0, W - .04, .02, D - .04, c, FABRIC);
    for (const s of pair) { box(s * (W / 2 - .014), (top + .2) / 2, 0, .012, top - .24, D - .03, c, FABRIC); box(0, (top + .2) / 2, s * (D / 2 - .014), W - .03, top - .24, .012, c, FABRIC); }
    const full = r.range(.35, 1), pale = [0xd9d8d0, 0xcfd2c6, 0xb9b4a4, 0x8fb4bc, 0xe4e0d4];
    box(0, .24 + (top - .3) * full / 2, 0, W - .08, (top - .3) * full, D - .08, 0xc4c3ba, FABRIC);
    for (let k = r.int(5, 10); k > 0; k--) box(r.range(-.3, .3) * W, .24 + (top - .3) * full + r.range(-.01, .09), r.range(-.28, .28) * D, r.range(.18, .34), r.range(.05, .11), r.range(.12, .26), r.pick(pale), FABRIC, r.range(-1.5, 1.5), r.range(-.3, .3));
    if (full > .7) box(W / 2 + .012, top - .14, r.range(-.15, .15), .014, .32, .22, r.pick(pale), FABRIC);
  },
  kickboards(w, d, h, r, box) {
    const colour = [0x3c78a8, 0x3c78a8, 0xc8573a, 0xd6b43a, 0x4a9a78];
    for (let i = 0; i < 2; i++) {
      const x = (i - .5) * w / 2, n = Math.round((i ? r.range(.4, 1) : 1) * (h - .02) / .037), one = r() < .5 ? r.pick(colour) : null;
      for (let k = 0; k < n; k++) {
        const c = one ?? r.pick(colour), a = r.range(-.09, .09), u = x + r.range(-.012, .012), y = .018 + k * .037;
        box(u, y, -.025, .3, .034, .34, c, 0, a);
        box(u + .17 * Math.sin(a), y, .16 * Math.cos(a), .2, .034, .06, c, 0, a);
      }
    }
    if (r() < .6) box(r.range(-.1, .1), .05, d / 2 - .06, .29, .035, .4, r.pick(colour), 0, r.range(-.4, .4), .28);
  },
  weighscale(w, d, h, r, box, rod) {
    const c = r.pick([0xd4cfc0, 0x5f7a70, 0x3a3d40]), y = h - .12;
    box(0, .05, .03, .36, .1, .42, c, METAL); box(0, .105, .05, .32, .012, .34, rubber);
    box(0, y / 2 + .08, -.15, .075, y - .1, .05, c, METAL);
    box(0, y, -.14, .46, .11, .05, c, METAL);
    box(0, y + .02, -.108, .42, .012, .008, chrome, METAL); box(0, y - .025, -.108, .42, .012, .008, chrome, METAL);
    for (let k = -9; k <= 9; k++) box(k * .022, y + .02, -.102, .002, k % 3 ? .012 : .02, .002, ink);
    box(r.range(-.14, .02), y + .016, -.095, .045, .065, .03, ink, METAL);
    box(r.range(.02, .16), y - .03, -.095, .028, .045, .028, brass, METAL);
    rod(.25, y, -.14, .018, .05, chrome, PI / 2, PI / 2);
    for (const s of pair) rod(s * .14, .012, .2, .045, .025, rubber);
  },
  hairdryers(w, d, h, r, box, rod) {   // on the wall, one to a mirror that is not there
    const n = Math.max(2, Math.round(w / .5)), z = -d / 2, c = r.pick([0xd9d6cb, 0xc9ccc9, 0xb8b29c]);
    for (let k = 0; k < n; k++) {
      const x = (k - (n - 1) / 2) * (w / n), y = 1.42;
      box(x, y, z + .05, .22, .28, .1, c);
      box(x, y - .06, z + .104, .16, .1, .012, 0xbab6a8);
      box(x, y + .09, z + .104, .05, .022, .01, ink);
      const down = r() < .2 ? .62 : .14;   // (one left hanging by its hose)
      const ny = y - down, nz = z + .16;
      bar(rod, x + .08, y - .12, z + .09, x + .1, Math.min(ny, y - .3), z + .13, .022, 0x8a8c88);
      bar(rod, x + .1, Math.min(ny, y - .3), z + .13, x + .03, ny - .03, nz, .022, 0x8a8c88);
      box(x + .02, ny, nz, .075, .075, .14, c); rod(x + .02, ny, nz + .095, .055, .06, ink, PI / 2);
    }
    box(0, 1.04, z + .09, w - .1, .025, .18, enamel);
    for (let k = -1; k <= 1; k += 2) box(k * (w / 2 - .2), .97, z + .06, .03, .12, .12, steel, METAL);
  },
  mopbucket(w, d, h, r, box, rod) {
    const c = r.pick([0xd8b21e, 0xd8b21e, 0x9c2e28, 0x35607c]);
    for (const s of pair) for (const t of pair) castor(box, rod, s * .11, t * .17, .06);
    box(0, .235, 0, .3, .28, .42, c);
    box(0, .385, 0, .32, .022, .44, c);
    box(0, .39, .06, .26, .012, .28, 0x4a4a3c);
    box(0, .45, -.13, .28, .12, .14, ink);
    bar(rod, .12, .5, -.13, .12, .62, -.2, .018, ink); bar(rod, -.12, .62, -.2, .12, .62, -.2, .022, ink); bar(rod, -.12, .5, -.13, -.12, .62, -.2, .018, ink);
    bar(rod, -.03, .42, .1, .22, 1.4, -.14, .026, 0x956844);
    for (let k = 0; k < 9; k++) box(-.03 + r.range(-.07, .07), .41, .1 + r.range(-.07, .07), .022, .09, .022, 0xb9b09a, FABRIC, r.range(-1, 1), r.range(-.8, .8));
    if (r() < .5) box(r.range(-.1, .1), .0035, .34, r.range(.2, .4), .001, r.range(.14, .24), 0x4c5a5c, 0, r.range(-1, 1));
  },
  lanereel(w, d, h, r, box, rod) {   // the lane ropes, wound up
    const W = w - .3, R = Math.min(.42, d / 2 - .06), y = h - R - .03, blue = r.pick([0x2a5d8c, 0x2f6a4a]);
    for (const s of pair) {
      const x = s * (W / 2 + .06);
      for (const t of pair) { bar(rod, x, .12, t * (d / 2 - .1), x, y, 0, .04); castor(box, rod, x, t * (d / 2 - .1)); }
      bar(rod, x, .16, -(d / 2 - .1), x, .16, d / 2 - .1, .03);
      // the flange of the drum: a spoked wheel
      for (let k = 0; k < 6; k++) { const a = k * PI / 3; bar(rod, s * W / 2, y, 0, s * W / 2, y + R * Math.sin(a), R * Math.cos(a), .02, steel); bar(rod, s * W / 2, y + R * Math.sin(a), R * Math.cos(a), s * W / 2, y + R * Math.sin(a + PI / 3), R * Math.cos(a + PI / 3), .022, steel); }
    }
    bar(rod, -W / 2 - .1, y, 0, W / 2 + .1, y, 0, .045, steel);
    const floats = Math.floor((W - .06) / .075);
    for (let k = 0; k < floats; k++) {
      const x = -W / 2 + .06 + k * .075, col = (k / 4 | 0) & 1 ? 0xd9d8d0 : r() < .5 && k < 5 ? 0xb23a2a : blue;
      rod(x, y, 0, R * 1.5 + r.range(-.02, .03), .055, col, PI / 2, PI / 2);
      rod(x + .036, y, 0, R * 1.2, .018, ink, PI / 2, PI / 2);
    }
    bar(rod, W / 2 - .05, y - R * .7, R * .2, W / 2 - .02, .03, R * .9, .014, 0xd9d8d0);
    for (let k = 0; k < 5; k++) rod(W / 2 - .02 - k * .08, .04, R * .9 + (k & 1) * .03, .075, .06, k & 1 ? 0xd9d8d0 : blue, PI / 2, PI / 2);
  },
  tileboxes(w, d, h, r, box) {   // and the tiles to put back
    const c = r.pick([0xdcdcd2, 0x6fb4bc, 0x2e6a68]);
    const at = [[-.22, -.2, 0], [.14, -.2, 0], [-.22, .1, 0], [-.19, -.18, 1], [-.21, -.19, 2]], n = r.int(3, 5);
    for (const [x, z, y] of at.slice(0, n)) {
      const a = r.range(-.12, .12), Y = .09 + y * .172;
      box(x, Y, z, .33, .17, .27, r.pick(card), 0, a);
      box(x, Y + .087, z, .06, .004, .272, 0x8d7a58, 0, a);
    }
    box(.24, .06, .16, .32, .11, .28, card[1], 0, .2);
    for (let j = 0; j < 5; j++) box(.24 + (j - 2) * .05, .15, .16 - (j - 2) * .01, .016, .15, .15, c, 0, .2, 0);
    for (let j = r.int(3, 7); j > 0; j--) box(r.range(-.4, .4), .006 + j * .0015, r.range(.2, .42), .15, .009, .15, c, 0, r.range(-3, 3));
  },
  // ---------------------------------------------------------------- the mall
  gumball(w, d, h, r, box, rod) {   // one, or a row of them
    const n = Math.max(1, Math.round(w / .5)), hues = [0xc23a30, 0xd9b92c, 0x2f7a4a, 0x2c5fa8, 0xd8d5c8, 0xc86a9c];
    for (let i = 0; i < n; i++) {
      const x = (i - (n - 1) / 2) * .5, c = r.pick([0xa8261f, 0xa8261f, 0x2a5d8c, 0xb98a1c]);
      rod(x, .02, 0, .36, .04, ink); rod(x, .4, 0, .06, .74, chrome); rod(x, .77, 0, .16, .03, c);
      box(x, .87, 0, .22, .18, .22, c, METAL);
      box(x, .86, .115, .1, .09, .012, chrome, METAL); rod(x, .875, .128, .045, .02, chrome, PI / 2); box(x, .815, .12, .06, .035, .02, ink);
      box(x, 1.11, 0, .34, .32, .34, 0xbccccc, GLASS, 0, 0, 2);
      const fill = r() < .15 ? r.int(0, 3) : r.int(14, 30), one = r() < .35 ? r.pick(hues) : null;
      for (let k = 0; k < fill; k++) { const a = r.range(-PI, PI), R = Math.sqrt(r()) * .12, y = .985 + (k / 30) * r.range(.09, .17); box(x + R * Math.sin(a), y, R * Math.cos(a), .044, .038, .044, one ?? r.pick(hues), 0, a, 0, true); }
      rod(x, 1.28, 0, .17, .045, c); box(x, 1.31, 0, .06, .04, .06, c, METAL, 0, 0, true);
      if (r() < .3) box(x + r.range(-.2, .2), .02, r.range(.18, .24), .04, .036, .04, r.pick(hues), 0, 0, 0, true);
    }
  },
  coinhorse(w, d, h, r, box, rod) {   // twenty pence a go, when it went
    const coat = r.pick([0xd9d2c0, 0x8a4f2c, 0x35353a]), mane = coat === 0x35353a ? 0xc9c2ae : 0x2c2018, base = r.pick([0x9c2e28, 0x2a5d8c, 0x2f6a4a]);
    box(0, .09, 0, w - .18, .18, d - .16, base, METAL); box(0, .19, 0, w - .24, .02, d - .22, rubber);
    rod(0, .38, 0, .13, .4, chrome); box(0, .26, 0, .28, .12, .22, 0x3a3d40);
    box(0, .72, 0, .66, .28, .25, coat); box(-.3, .73, 0, .14, .3, .27, coat);
    box(.33, .93, 0, .18, .42, .17, coat, 0, 0, 0, false, [0, 0, Math.sin(-.28), Math.cos(-.28)]);
    box(.48, 1.11, 0, .3, .17, .16, coat, 0, 0, 0, false, [0, 0, Math.sin(-.14), Math.cos(-.14)]);
    for (const s of pair) { box(.39, 1.23, s * .05, .04, .1, .035, coat); box(.49, 1.14, s * .083, .03, .03, .008, ink); }
    for (let k = 0; k < 6; k++) box(.24 + k * .03, .87 + k * .055, 0, .11, .07, .05, mane, FABRIC, 0, 0, false, [0, 0, Math.sin(-.3), Math.cos(-.3)]);
    for (let k = 0; k < 4; k++) box(-.39 - k * .02, .73 - k * .075, 0, .06, .1, .09 - k * .012, mane, FABRIC);
    for (const s of pair) for (const t of pair) { bar(rod, t * .25, .64, s * .09, t * .33 + .05, .43, s * .11, .075, coat); bar(rod, t * .33 + .05, .43, s * .11, t * .31, .25, s * .11, .05, coat); box(t * .31, .225, s * .11, .08, .05, .06, ink); }
    box(.02, .875, 0, .26, .05, .27, 0x6e2a28); box(-.1, .91, 0, .05, .08, .2, 0x6e2a28); box(.14, .91, 0, .05, .09, .14, 0x6e2a28);
    for (const s of pair) { box(.02, .76, s * .135, .09, .22, .008, 0x4a2a20); box(.02, .62, s * .15, .09, .03, .06, chrome, METAL); bar(rod, .46, 1.05, s * .09, .14, .93, s * .05, .012, ink); }
    rod(.34, .97, 0, .025, .3, chrome, PI / 2);
    // the post with the slot
    rod(-w / 2 + .2, .5, d / 2 - .16, .06, .66, chrome); box(-w / 2 + .2, .9, d / 2 - .16, .16, .22, .11, base, METAL); box(-w / 2 + .2, .95, d / 2 - .1, .05, .012, .006, ink); box(-w / 2 + .2, .86, d / 2 - .1, .09, .05, .006, paper);
  },
  photobooth(w, d, h, r, box, rod) {   // a stool, a curtain half drawn, and nobody behind it
    const c = r.pick([0x59656e, 0x7c2c28, 0x3b4a40, 0x8a8478]), W = w - .08, D = d - .1, X = W / 2, Z = D / 2;
    box(0, .03, 0, W, .06, D, ink, METAL);
    box(0, h / 2 + .03, -Z + .02, W, h - .06, .04, c, METAL);
    box(-X + .02, h / 2 + .03, 0, .04, h - .06, D, c, METAL);
    box(X - .2, h / 2 + .03, 0, .4, h - .06, D, c, METAL);   // the machine in it
    box(0, h - .03, 0, W + .02, .06, D + .02, c, METAL);
    box(0, h - .2, Z - .02, W, .26, .05, c, METAL); box(0, h - .2, Z + .008, W - .16, .18, .008, 0xd9d2bc, OPAL);
    const ix = X - .405;   // the face of the machine inside
    box(ix, 1.28, 0, .012, .52, D * .6, 0x2b2d2e); box(ix - .008, 1.38, 0, .006, .2, .24, 0x18242a, METAL); box(ix - .01, 1.38, 0, .004, .05, .05, 0x8fa0a8, METAL);
    box(ix - .008, 1.1, .08, .01, .04, .12, chrome, METAL);
    rod(-X + .3, .25, -.05, .05, .44, chrome); rod(-X + .3, .06, -.05, .28, .03, chrome); rod(-X + .3, .49, -.05, .32, .06, 0x2a2b2e);
    // the curtain
    const drawn = r.range(.3, .8), tone = r.pick([0x4a2430, 0x2c3a52, 0x3a3328]), x0 = -X + .05, x1 = x0 + (ix - x0) * drawn;
    rod((x0 + ix) / 2, h - .36, Z - .03, .018, ix - x0, chrome, PI / 2, PI / 2);
    for (let x = x0, k = 0; x < x1; x += .055, k++) box(x + .025, (h - .36 + .55) / 2, Z - .03 + (k & 1 ? .025 : -.012), .07, h - .36 - .55, .018, tone, FABRIC, k & 1 ? .45 : -.45);
    // the slot the pictures came out of, and a strip still in it
    box(X - .2, .95, Z + .008, .22, .2, .012, ink); box(X - .2, .9, Z + .016, .16, .02, .008, chrome, METAL);
    if (r() < .5) box(X - .2, .84, Z + .02, .055, .16, .002, paper);
    box(X - .2, 1.55, Z + .006, .28, .4, .008, 0x9fa6a4, OPAL);
  },
  standee(w, d, h, r, box, rod) {   // a cut-out on a strut; what it was advertising has faded right off it
    const c = r.pick([0xb8573f, 0x3f7a86, 0xc9a23a, 0x7a5c8c]), H = h - .06, lean = .1;
    const front = (x, y, W, H2, col, dz = 0, round = false) => box(x, y * Math.cos(lean), .04 - y * Math.sin(lean) + dz, W, H2, .012, col, 0, 0, -lean, round);
    front(0, H * .3, .46, H * .6, c);
    front(0, H * .68, .34, H * .2, c);
    front(0, H * .87, .16, H * .2, c);
    front(0, H * .985, .11, .05, enamel);
    front(0, H * .36, .38, H * .22, 0xd9d2bc, .008);
    front(.04, H * .66, .2, .06, 0xd9d2bc, .008);
    front(-.07, H * .13, .22, .09, enamel, .008);
    bar(rod, 0, H * .62, -.05, 0, .02, -.24, .02, 0xa67d55);
    box(0, .012, .05, .5, .024, .1, 0x9b7856);
  },
  foldtables(w, d, h, r, box, rod) {   // trestles folded and leant together at the end of the day
    const W = w - .1, n = r.int(3, 5), lean = .08;
    for (let k = 0; k < n; k++) {
      const z = -d / 2 + .07 + k * .085, x = r.range(-.04, .04);
      box(x, h / 2 + .01, z, W, h - .04, .03, r.pick([0xbfb7a4, 0xbfb7a4, 0x8a6a48]), WOOD, 0, -lean);
      for (const s of pair) box(x, h / 2 + .01 + s * (h / 2 - .03), z - s * (h / 2 - .03) * Math.sin(lean), W + .01, .025, .036, steel, METAL, 0, -lean);
      for (const s of pair) { bar(rod, x + s * W * .34, .12, z + .035, x + s * W * .34, h - .2, z - .03, .024, ink); bar(rod, x + s * W * .34, h * .3, z + .03, x + s * W * .06, h * .66, z + .01, .014, ink); }
    }
  },
  scrubber(w, d, h, r, box, rod) {   // the cleaner's machine, where the shift ended
    const c = r.pick([0x9c2e28, 0x35607c, 0x4d6a44, 0xb98a1c]);
    box(0, .1, .36, .66, .14, .5, ink); box(0, .025, .36, .6, .05, .44, 0x6a5a3c, FABRIC);
    for (const s of pair) { rod(s * .28, .13, -.28, .26, .07, rubber, PI / 2, PI / 2); rod(s * .32, .13, -.28, .1, .02, steel, PI / 2, PI / 2); }
    box(0, .42, -.12, .52, .46, .56, c); box(0, .68, -.16, .44, .08, .46, c); box(0, .735, -.1, .2, .03, .2, ink, 0, 0, 0, true);
    box(0, .34, .2, .4, .26, .1, c);
    bar(rod, -.18, .62, -.36, -.24, h - .06, -.56, .032, chrome); bar(rod, .18, .62, -.36, .24, h - .06, -.56, .032, chrome);
    bar(rod, -.3, h - .06, -.56, .3, h - .06, -.56, .04, ink);
    box(0, h - .12, -.52, .24, .07, .07, ink); box(.07, h - .08, -.5, .04, .02, .04, 0x9c2e28);
    bar(rod, .2, .6, .1, .3, .06, .34, .05, 0x2a2b2e);
    box(0, .11, -.55, .62, .025, .06, steel, METAL); box(0, .06, -.56, .64, .07, .02, rubber);
    for (const s of pair) bar(rod, s * .14, .24, -.38, s * .24, .1, -.54, .02, steel);
    // its lead, round and round on the floor
    let x = .25, z = -.4; for (let k = 0; k < 16; k++) { const a = k * .7 + r.range(-.2, .2), l = .11 + k * .004, X = x + Math.sin(a) * l, Z = z + Math.cos(a) * l; if (Math.abs(X) < w / 2 - .03 && Math.abs(Z) < d / 2 - .03) { bar(rod, x, .009, z, X, .009, Z, .014, 0xc9601e); x = X; z = Z; } }
  },
  shopbaskets(w, d, h, r, box, rod) {   // a stack of them by the door
    const c = r.pick([0x9c2e28, 0x27508c, 0x2f6a4a]), n = r.int(5, 11);
    const one = (y, a, x) => {
      const co = Math.cos(a), si = Math.sin(a), part = (u, v, t, W, H, D, m = 0) => box(x + u * co + t * si, v, t * co - u * si, W, H, D, c, m, a);
      part(0, y + .012, 0, .34, .016, .22);
      for (const s of pair) { part(s * .19, y + .12, 0, .016, .2, .27); part(0, y + .12, s * .135, .38, .2, .016, 9); part(0, y + .222, s * .14, .42, .022, .022); part(s * .2, y + .222, 0, .022, .022, .28); }
    };
    let x = 0;
    for (let k = 0; k < n; k++) { x = r.range(-.012, .012); one(k * .055, r.range(-.07, .07), x); }
    const y = (n - 1) * .055 + .22, a = r.range(-.4, .4);
    for (const s of pair) { bar(rod, x - .15, y, s * .14, x - .15, y + .1, s * .05, .012, ink); bar(rod, x + .15, y, s * .14, x + .15, y + .1, s * .05, .012, ink); bar(rod, x - .15, y + .1, s * .05, x + .15, y + .1, s * .05, .016, ink); }
  },
  shopbasket(w, d, h, r, box, rod) {   // one that got away
    const c = r.pick([0x9c2e28, 0x27508c, 0x2f6a4a]);
    box(0, .012, 0, .34, .016, .22, c);
    for (const s of pair) { box(s * .19, .12, 0, .016, .2, .27, c); box(0, .12, s * .135, .38, .2, .016, c, 9); box(0, .222, s * .14, .42, .022, .022, c); box(s * .2, .222, 0, .022, .022, .28, c); bar(rod, -.15, .22, s * .14, -.15, .3, s * .19, .012, ink); bar(rod, .15, .22, s * .14, .15, .3, s * .19, .012, ink); bar(rod, -.15, .3, s * .19, .15, .3, s * .19, .016, ink); }
    if (r() < .5) box(r.range(-.06, .06), .035, r.range(-.04, .04), .14, .03, .1, paper, 0, r.range(-1, 1));
  },
  fakeplant(w, d, h, r, box, rod) {   // as green as the day it was moulded, under its dust
    const pot = r.pick([0x8d8a80, 0x3a3d40, 0x9a6248]), green = r.pick([0x2f6a2c, 0x3d7a34, 0x276040]), H = h - .42;
    rod(0, .19, 0, .34, .38, pot); rod(0, .39, 0, .38, .04, pot); box(0, .41, 0, .32, .01, .32, 0x4a3a28, 0, 0, 0, true);
    rod(0, .4 + H / 2, 0, .022, H, 0x6a5232);
    // one leaf, moulded once, many times over, at even turns
    const n = 34;
    for (let k = 0; k < n; k++) { const t = k / n, a = k * 2.399, y = .48 + H * t * .9, L = .26 * (1 - .45 * t); box(Math.sin(a) * L * .48, y + L * .22, Math.cos(a) * L * .48, L * .42, L, .008, green, LEAF, a, 1.0 - .5 * t); }
    box(0, .42 + H, 0, .08, .16, .008, green, LEAF, 0, 0); box(0, .42 + H, 0, .08, .16, .008, green, LEAF, PI / 2, 0);
  },
  casestack(w, d, h, r, box, rod) {   // suitcases on a low stand, biggest at the bottom
    box(0, .05, 0, w - .06, .1, d - .08, 0x3a3029, WOOD);
    const n = Math.max(1, Math.round(w / .75));
    for (let i = 0; i < n; i++) {
      let y = .1; const x = (i + .5) * w / n - w / 2;
      for (let k = 0; k < 3 && y < h - .18; k++) {
        const W = Math.min(w / n - .1, .66 - k * .13), H = Math.min(h - y, r.range(.17, .24)), a = r.range(-.09, .09), c = r.pick([0x894a30, 0x3c5268, 0x43504a, 0x7c2c28, 0x695748, 0x22262c]);
        box(x, y + H / 2, 0, W, H - .008, Math.min(d - .14, .4) - k * .03, c, 0, a);
        box(x, y + H / 2, 0, W * .06, H - .004, Math.min(d - .14, .4) - k * .03 + .006, 0x2c2420, 0, a);
        for (const s of pair) box(x + s * W * .3, y + H / 2, 0, .03, H - .002, Math.min(d - .14, .4) - k * .03 + .01, 0x6a4a2c, 0, a);
        box(x, y + H / 2 + .02, (Math.min(d - .14, .4) - k * .03) / 2 + .016, .13, .025, .025, ink, 0, a);
        y += H;
      }
    }
  },
};
