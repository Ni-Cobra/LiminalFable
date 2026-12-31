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
  photobooth(w, d, h, r, box, rod) {   // a stool, a curtain half drawn, and nobody behind it
    const c = r.pick([0x59656e, 0x7c2c28, 0x3b4a40, 0x8a8478]), W = w - .08, D = d - .1, X = W / 2, Z = D / 2;
    box(0, .03, 0, W, .06, D, ink, METAL);
    box(0, h / 2 + .0275, -Z + .02, W - .006, h - .067, .04, c, METAL);
    box(-X + .02, h / 2 + .0255, .003, .04, h - .07, D - .006, c, METAL);
    box(X - .202, h / 2 + .023, 0, .396, h - .074, D - .012, c, METAL);   // the machine in it
    box(0, h - .03, 0, W + .02, .06, D + .02, c, METAL);
    box(0, h - .2, Z - .022, W - .012, .26, .05, c, METAL); box(0, h - .2, Z + .008, W - .16, .18, .008, 0xd9d2bc, OPAL);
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
};
