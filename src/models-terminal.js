// What stands about in the terminal (level 6), in the manner of models.js, which calls these for the names it does not know itself.
// All of it is blank: there is a board, a sign or a screen wherever there would be one, and never anything on it.
const WOOD = 1, METAL = 2, FABRIC = 3, OPAL = 4, PANE = 5, FLAPS = 26;   // (FLAPS: a split-flap board, materials.js)
const PI = Math.PI, pair = [-1, 1];
const ink = 0x202326, rubber = 0x141519, chrome = 0xb7bbb8, steel = 0x858a8c, dull = 0x5f6467, pale = 0xc9ccc8, yellow = 0xe0a81e;

// each: (w, d, h, r, box, rod): see models.js
export const MODELS = {
  // black shells on a beam, looking the way they were bolted down
  gateseats(w, d, h, r, box) {
    const n = Math.round(w / .5), hide = r.pick([0x24272b, 0x24272b, 0x2c3a4a, 0x4a2e2c]);
    box(0, .3, -.02, w - .1, .07, .09, steel, METAL);
    for (const s of pair) { box(s * (w / 2 - .4), .15, 0, .06, .3, .07, steel, METAL); box(s * (w / 2 - .4), .02, 0, .08, .04, .56, steel, METAL); }
    for (let k = 0; k < n; k++) {
      const x = (k + .5 - n / 2) * .5;
      if (r() < .07) { box(x, .4, 0, .42, .03, .4, 0x8f8a7c); continue; }   // (a little table)
      box(x, .425, .03, .45, .06, .43, hide, FABRIC, 0, -.07); box(x, .68, -.2, .45, .48, .055, hide, FABRIC, 0, -.2);
    }
    for (let k = 0; k <= n; k += 4) { const x = (k - n / 2) * .5 * .985; box(x, .62, .02, .035, .03, .36, chrome, METAL); box(x, .47, .16, .03, .3, .03, chrome, METAL); }
  },
  podium(w, d, h, r, box) {
    box(0, h / 2 - .03, 0, w - .06, h - .06, d - .24, 0x6c5c4a, WOOD); box(0, h - .03, .04, w, .05, d - .04, 0x2d3033, METAL); box(0, .05, 0, w - .12, .1, d - .3, ink);
    box(-w * .22, h + .19, -.12, .44, .3, .035, ink, 0, PI, .16); box(-w * .22, h + .19, -.143, .4, .26, .01, 0x30363e, 0, PI, .16); box(-w * .22, h + .03, -.08, .05, .1, .05, ink);
    box(w * .24, h + .03, -.1, .2, .06, .2, 0x3a3e42);
    for (const s of pair) box(s * (w / 2 - .02), h / 2, .02, .03, h - .02, d - .16, steel, METAL);
  },
  gatesign(w, d, h, r, box) { const z = -d / 2 + .12; box(0, h - .18, z, w - .16, .4, .16, 0x25282b, METAL); box(0, h - .18, z + .084, w - .24, .3, .012, yellow, OPAL); },
  // the same over a gate nobody has turned on
  deadsign(w, d, h, r, box) { const z = -d / 2 + .12; box(0, h - .18, z, w - .16, .4, .16, 0x25282b, METAL); box(0, h - .18, z + .084, w - .24, .3, .012, 0x2e3134); },
  // ---- on a wall sixteen metres high (its plane is at z = -d / 2)
  rib16(w, d, h, r, box) { const z = -d / 2 + .12; box(0, h / 2, z, .22, h, .24, 0xa7acac, METAL); box(0, h / 2, z + .06, .3, h, .06, 0x8b9091, METAL); box(0, .3, z + .02, .4, .6, .3, dull, METAL); },
  wallband(w, d, h, r, box) { box(0, h / 2, -d / 2 + .05, w, h, .1, 0x5b6164, METAL); box(0, .02, -d / 2 + .065, w, .03, .13, chrome, METAL); },
  // an advertisement, lit from behind, two metres over anybody's head. It has faded to the colour of the paper, more on one side than on the other
  advert(w, d, h, r, box) {
    const z = -d / 2 + .16, c = r.pick([[0x7c878c, 0x6a757b], [0x8b877c, 0x7a7468], [0x7d867f, 0x6c756f], [0x89827f, 0x777070]]), low = r.range(.2, .42);
    box(0, h / 2, z - .04, w, h, .24, 0x2a2d30, METAL); box(0, h * (1 + low) / 2 - .06, z + .084, w - .2, h * (1 - low) - .12, .012, c[0], OPAL); box(0, h * low / 2 + .05, z + .084, w - .2, h * low - .1, .012, c[1], OPAL);
    for (const s of pair) box(s * w * .3, h + .16, z + .3, .1, .08, .6, dull, METAL);
  },
  adout(w, d, h, r, box) {
    const z = -d / 2 + .16; box(0, h / 2, z - .04, w, h, .24, 0x2a2d30, METAL); box(0, h / 2, z + .084, w - .2, h - .2, .012, 0x5c6163);
    if (r() < .5) for (let k = 0; k < 7; k++) box((k - 3) * (w - .5) / 7, h / 2, z + .07, .05, h - .3, .05, 0x8f9596);   // (its face is off: tubes)
    for (const s of pair) box(s * w * .3, h + .16, z + .3, .1, .08, .6, dull, METAL);
  },
  // a bank of screens. One or two still have something to show, and that is a blue with nothing in it
  videowall(w, d, h, r, box) {
    const nx = Math.max(3, Math.round(w / 1.45)), ny = Math.max(1, Math.round(h / 1.1)), z = -d / 2 + .3, sx = w / nx, sy = h / ny, on = [r.int(0, nx * ny - 1), r() < .4 ? r.int(0, nx * ny - 1) : -1], gone = r() < .5 ? r.int(0, nx * ny - 1) : -1;
    box(0, h / 2, z - .1, w + .1, h + .1, .26, ink, METAL);
    for (let j = 0; j < ny; j++) for (let k = 0; k < nx; k++) {
      const x = (k + .5 - nx / 2) * sx, y = (j + .5) * sy, id = k + j * nx;
      if (id === gone) { box(x, y, z + .03, sx * .2, .03, .05, 0x8a6a30); continue; }
      box(x, y, z + .06, sx - .03, sy - .03, .1, 0x1a1c1f, METAL); box(x, y, z + .114, sx - .14, sy - .14, .01, on.includes(id) ? 0x2a4a8a : r() < .1 ? 0x24282c : 0x15181b, on.includes(id) ? OPAL : 0);
    }
  },
  // a clock four metres across, with its hours and no hands
  greatclock(w, d, h, r, box, rod) {
    const R = Math.min(w, h) / 2, z = -d / 2 + .16, y = h / 2;
    box(0, y, z - .04, 2 * R, .2, 2 * R, 0x2a2d30, METAL, 0, PI / 2, true); box(0, y, z + .07, 2 * R - .24, .05, 2 * R - .24, 0xb9bdb6, 0, 0, PI / 2, true);
    for (let k = 0; k < 12; k++) { const a = k * PI / 6, L = k % 3 ? .3 : .62; box(Math.sin(a) * (R - .22 - L / 2), y + Math.cos(a) * (R - .22 - L / 2), z + .1, k % 3 ? .09 : .17, .02, L, ink, 0, PI / 2, PI / 2 - a); }
    rod(0, y, z + .12, .24, .08, ink, PI / 2);
  },
  louvre(w, d, h, r, box) { const z = -d / 2 + .06; box(0, h / 2, z, w - .3, h, .08, 0x3a3f42, METAL); for (let y = .12; y < h - .05; y += .2) box(0, y, z + .06, w - .4, .04, .12, 0x8b9091, METAL, 0, .5); },
  // a door that is only known by its outline: no handle on this side, a plate where the hand goes
  flushdoor(w, d, h, r, box) {
    const z = -d / 2 + .006, W = w - .3, two = W > 1.4;
    box(0, h / 2, z, W, h, .008, 0x9da3a3, METAL);
    for (const s of pair) box(s * W / 2, h / 2, z + .004, .025, h, .012, ink); box(0, h, z + .004, W, .025, .012, ink); if (two) box(0, h / 2, z + .004, .016, h, .012, ink);
    box(two ? .22 : W * .36, 1.08, z + .008, .12, .34, .008, chrome, METAL); box(0, .16, z + .006, W - .1, .26, .008, 0x777d7f, METAL);
  },
  // the hole a baggage belt goes through, framed, and a lamp either side of it that would turn if anything were wrong
  beltmouth(w, d, h, r, box) {
    const z = -d / 2 + .07;
    for (const s of pair) { box(s * (w / 2 - .5), h / 2, z, .3, h, .14, 0x6d7376, METAL); box(s * (w / 2 - .5), h + .12, z + .06, .14, .22, .14, 0xc06a16, r() < .5 ? OPAL : 0); }
    box(0, h - .12, z, w - 1, .26, .14, 0x6d7376, METAL); for (let k = 0; k < 8; k++) box((k - 3.5) * .3, h - .12, z + .074, .11, .2, .008, k & 1 ? ink : yellow, 0);
  },
  // cases, all of those that ever came down here, thrown on one another
  caseheap(w, d, h, r, box, rod) {
    for (const [n, R, y] of [[30, 1, .13], [22, .78, .4], [13, .5, .66], [6, .25, .9]]) for (let k = 0; k < n; k++) {
      const a = 2.399 * k + r() * .5, q = Math.sqrt((k + .5) / n) * R, x = Math.sin(a) * q * (w / 2 - .3), z = Math.cos(a) * q * (d / 2 - .3), t = r.range(-PI, PI), flat = r() < .8, c = r.pick([0x202327, 0x202327, 0x25282d, 0x2b3440, 0x3f2524, 0x3b403f, 0x4a4034, 0x26362f]), big = r.range(.85, 1.12), s = Math.sin(t), co = Math.cos(t);
      const p = r.range(-.22, .22); if (flat) { box(x, y, z, .48 * big, .25, .7 * big, c, r() < .3 ? FABRIC : 0, t, p); for (const u of pair) box(x + s * u * .2 * big, y - Math.sin(p) * u * .2 * big, z + co * u * .2 * big, .49 * big, .262, .045, u > 0 && r() < .5 ? 0x55585a : ink, METAL, t, p); box(x + s * .37 * big, y - Math.sin(p) * .37 * big, z + co * .37 * big, .22, .05, .05, ink, 0, t, p); if (y > .3) for (const u of pair) box(x - s * .33 * big + co * u * .19, y + .15, z - co * .33 * big - s * u * .19, .05, .06, .07, rubber, 0, t, p); } else { box(x, y + .06, z, .46 * big, .62, .26, c, 0, t, .5 + p); }
    }
  },
  // a board hung across the way, yellow and lit from inside, with nothing on it
  overhead(w, d, h, r, box, rod) {
    const low = h < 3.5, y = low ? Math.max(2.4, h - .29) : Math.min(h - .75, 3.5), part = r.range(.3, .6) * w;   // (right under a low ceiling, or hung from a high one)
    box(0, y, 0, w, .5, .15, 0x26292c, METAL);
    for (const s of pair) { box(-(w - part) / 2 + .02, y, s * .078, part - .08, .4, .01, yellow, OPAL); box(part / 2, y, s * .078, w - part - .08, .4, .01, 0x33383c); if (!low) rod(s * w * .36, (y + h) / 2 + .12, 0, .025, h - y - .24, steel); }
  },
  flapboard(w, d, h, r, box, rod) {
    const H = 1.55, y = Math.max(2.35 + H / 2, Math.min(h - H / 2 - .25, 4.3));
    box(0, y, 0, w, H, .24, 0x1c1e20, METAL);
    for (const s of pair) { box(0, y - .02, s * .123, w - .22, H - .22, .008, 0x1a1c1e, FLAPS, s > 0 ? 0 : PI); rod(s * w * .4, (y + h + H / 2) / 2, 0, .04, Math.max(.05, h - y - H / 2), steel); box(0, y + s * (H / 2 - .02), 0, w + .02, .04, .26, steel, METAL); }
  },
  // a board as wide as a street, on two legs. All it has to say is that it could
  bigboard(w, d, h, r, box, rod) {
    const H = 3.2, y = h - H / 2;
    box(0, y, 0, w, H, .42, 0x1b1d1f, METAL); box(0, h + .03, 0, w + .1, .08, .56, steel, METAL); box(0, h - H - .03, 0, w + .1, .08, .56, steel, METAL);
    for (const s of pair) {
      for (const q of [-1, 0, 1]) box(q * (w / 3), y, s * .214, w / 3 - .16, H - .3, .008, 0x1a1c1e, FLAPS, s > 0 ? 0 : PI);
      box(s * (w / 2 - .24), (h - H) / 2, 0, .3, h - H, .3, steel, METAL); box(s * (w / 2 - .24), .03, 0, .7, .06, .5, dull, METAL);
    }
  },
  // the lit strip over the front of a shop, where its name would be
  fascia(w, d, h, r, box) {
    const c = r.pick([0x2b3338, 0x43302c, 0x2f3d38, 0x35323d]), z = -d / 2 + .07;
    box(0, h - .42, z, w, .72, .12, c, METAL); box(0, h - .42, z + .064, w * r.range(.4, .7), .34, .01, r.pick([0xe9e4d6, 0xe9e4d6, 0xcfdcea, yellow]), OPAL);
    for (const s of pair) box(s * (w / 2 - .08), h / 2, z, .16, h, .12, c, METAL);
  },
  // three seats of an aircraft, belts crossed on them
  cabinseats(w, d, h, r, box) {
    const c = 0x33455c;
    box(0, .2, .02, w - .1, .05, .3, dull, METAL); for (const s of pair) box(s * .45, .1, 0, .04, .2, .34, dull, METAL);
    for (let k = -1; k < 2; k++) {
      const x = k * .49; box(x, h - .06, .05, .44, .13, .46, c, FABRIC, 0, -.05); box(x, h + .32, -.17, .44, .72, .1, c, FABRIC, 0, -.16); box(x, h + .6, -.2, .26, .17, .1, 0xc9c6ba, 0, 0, -.16);
      box(x, h + .012, .05, .4, .012, .05, 0x8f9294, METAL, r.range(-.3, .3), -.05);
    }
    for (const q of [-1.5, -.5, .5, 1.5]) box(q * .49, h + .17, .02, .05, .04, .4, 0x55585c);
  },
  // three metres of lockers over them, shut, and the lamps under those. (w: along the cabin)
  bins(w, d, h, r, box) {
    box(0, h + .22, -d / 2 + .46, w, .42, .1, 0xcfcec6, 0, 0, -.25); box(0, h + .015, -d / 2 + .36, w, .04, .72, 0xc6c5bd);
    for (let x = -w / 2 + .5; x < w / 2; x += 1) { box(x, h + .08, -d / 2 + .53, .14, .035, .02, 0x8f9294, METAL); box(x, h - .01, -d / 2 + .44, .3, .012, .1, 0xf0e8d0, OPAL); }
    for (let x = -w / 2; x <= w / 2; x += 1) box(x, h + .22, -d / 2 + .5, .012, .42, .05, 0x7d7d78, 0, 0, -.25);
  },
  // four metres of the side of a moving walkway: a skirt, a pane, a rail of rubber
  handrail(w, d, h, r, box) {
    box(0, .07, 0, w, .14, d - .02, 0x6d7274, METAL); box(0, .2, 0, w, .13, .2, steel, METAL);
    box(0, .56, 0, w, .6, .014, 0x9db3b4, PANE); box(0, .87, 0, w, .04, .05, chrome, METAL); box(0, .915, 0, w, .055, .085, rubber);
    for (let x = -w / 2 + .5; x < w / 2; x += 1) box(x, .5, 0, .03, .7, .04, steel, METAL);
  },
  railend(w, d, h, r, box) {
    const R = .36, y = .57, X = .1;
    box(0, .57, 0, .3, .62, .03, 0x8b8f8c, METAL);
    for (let k = 0; k < 9; k++) { const a = PI / 2 + (k + .5) * PI / 9; box(X + R * Math.cos(a), y + R * Math.sin(a), 0, .085, .055, PI * R / 9 + .03, rubber, 0, PI / 2, -Math.atan2(Math.cos(a), -Math.sin(a))); }
  },
  vending(w, d, h, r, box) {
    const c = r.pick([0x34424f, 0x4c2f2b, 0x3b3f41]);
    box(0, h / 2, -.03, w - .06, h - .02, d - .12, c, METAL); box(-.12, h * .58, d / 2 - .08, w * .62, h * .7, .03, 0x7f8b94, OPAL);
    for (let k = 0; k < 5; k++) box(-.12, .5 + k * .25, d / 2 - .06, w * .6, .018, .02, ink, METAL);
    box(w * .34, h * .6, d / 2 - .08, .13, .5, .03, ink); box(w * .34, h * .68, d / 2 - .06, .08, .05, .012, 0x8fb0d8, OPAL); box(-.1, .2, d / 2 - .075, w * .55, .2, .03, ink);
  },
  checkdesk(w, d, h, r, box) {
    box(0, h / 2 - .04, .1, w - .04, h - .1, d - .3, 0x8b8578); box(0, h - .025, .06, w, .05, d - .1, 0x393d40, METAL); box(0, .06, .13, w - .1, .12, d - .28, ink);
    box(0, h * .48, d / 2 - .035, w - .14, h * .62, .02, r.pick([0x3f5870, 0x3f5870, 0x5b6468]));
    for (const s of pair) box(s * .46, h + .17, -.16, .4, .27, .035, ink, 0, PI, .12);
    box(0, .72, -d / 2 + .16, w - .1, .04, .42, 0x8b8578); box(.62, h + .035, .02, .24, .07, .2, 0x3a3e42);
  },
  deskboard(w, d, h, r, box, rod) {
    for (const s of pair) rod(s * (w / 2 - .12), h / 2, 0, .04, h, steel);
    box(0, h - .3, 0, w - .12, .56, .12, ink, METAL); { const on = r() < .62; box(0, h - .3, .064, w - .22, .45, .008, on ? 0x8494ac : 0x202427, on ? OPAL : 0); }
  },
  // the outside of a machine that looks into bags. (Its middle is in the wall)
  scanner(w, d, h, r, box) {
    for (const s of pair) { box(s * (w / 2 + .03), h / 2, 0, .1, h, d, 0x9aa0a2, METAL); box(s * (w / 2 + .085), .5, 0, .012, .5, d - .3, 0x3f5870); }
    box(0, h - .16, 0, w + .16, .32, d, 0x9aa0a2, METAL);
    for (const q of pair) { box(0, h - .17, q * (d / 2 + .006), w + .02, .1, .012, ink); box(w * .36, h - .06, q * (d / 2 - .1), .08, .16, .08, yellow, OPAL); }
  },
  detector(w, d, h, r, box) {
    for (const s of pair) { box(s * (w / 2 - .06), h / 2 - .05, 0, .1, h - .1, .5, 0xbcc0bd); box(s * (w / 2 - .006), .9, 0, .01, 1.5, .4, 0x6d7274); }
    box(0, h - .13, 0, w, .24, .5, 0xbcc0bd); box(0, h - .13, .256, .3, .06, .01, 0x9fd0a8, OPAL); box(0, .012, 0, w - .2, .02, .56, ink);
  },
  traybox(w, d, h, r, box) {
    box(0, h / 2 + .01, 0, w - .02, h - .02, d - .04, 0x9aa0a2, METAL);
    for (const s of pair) { box(0, .7, s * (d / 2 - .012), w - .28, .44, .012, 0x0c0d0e); box(0, .95, s * (d / 2 - .01), w - .1, .04, .02, yellow); }
  },
  // steel, down from the roof, that a belt hangs in
  hanger(w, d, h, r, box, rod) {
    for (const s of pair) { rod(s * (w / 2 + .07), h / 2 - .27, 0, .045, h + .5, dull); box(s * (w / 2 + .07), .5, 0, .03, .05, 2.4, dull, METAL); }
    box(0, -.52, 0, w + .3, .1, .1, dull, METAL);
  },
  dolly(w, d, h, r, box, rod) {
    box(0, h - .06, 0, w - .3, .08, d - .1, 0x565c60, METAL); box(0, h - .012, 0, w - .4, .02, d - .2, 0x3c4042, METAL);
    for (const a of pair) for (const b of pair) { box(a * (w / 2 - .45), .15, b * (d / 2 - .22), .3, .09, .3, rubber, 0, 0, PI / 2, true); box(a * (w / 2 - .17), h + .3, b * (d / 2 - .09), .05, .7, .05, yellow, METAL); }
    for (const a of pair) for (const y of [h + .3, h + .62]) box(a * (w / 2 - .17), y, 0, .04, .05, d - .16, yellow, METAL);
    rod(w / 2 + .1, .3, 0, .05, .7, dull, PI / 2, PI / 2);
    for (let k = r.int(0, 3), x = -w / 2 + .55; k > 0 && x < w / 2 - .5; k--, x += r.range(.4, .6)) MODELS.case(.3, .5, .72, r, (u, y, v, a, b, c, col, mat = 0, yw = 0, pt = 0, round = false) => { if (!round) box(x + u, h + y, v, a, b, c, col, mat, yw, pt); });
  },
  control(w, d, h, r, box) {
    box(0, h / 2, 0, w - .16, h, d - .14, 0x727a72, METAL); box(0, h * .72, d / 2 - .06, w - .32, .3, .012, 0x14181a);
    for (let k = 0; k < 4; k++) box(-.24 + k * .16, h * .52, d / 2 - .055, .05, .05, .03, [0x2f6a3c, 0x9a2a22, 0x8a8d8a, 0x8a8d8a][k], k < 1 && r() < .6 ? OPAL : 0);
    box(.24, h * .4, d / 2 - .04, .1, .1, .06, 0xa8281e); box(0, h + .06, 0, .1, .12, .1, 0xd8761a, OPAL);
  },
  trolleys(w, d, h, r, box, rod) {
    for (let k = 0; k < 6; k++) {
      const x = -w / 2 + .42 + k * .32;
      for (const s of pair) { rod(x, .5, s * .24, .028, .9, chrome, -.2, PI / 2); box(x + .3, .2, s * .22, .74, .03, .03, chrome, METAL); box(x - .02, .06, s * .24, .12, .12, .04, rubber); }
      box(x - .09, .94, 0, .05, .05, .58, r.pick([0x3a5a80, 0x3a5a80, ink])); box(x + .28, .23, 0, .7, .02, .4, chrome, METAL); box(x + .02, .55, 0, .02, .2, .42, pale, METAL);
    }
  },
  // a case on wheels
  case(w, d, h, r, box) {
    const c = r.pick([0x25282d, 0x25282d, 0x39465a, 0x5d2b2b, 0x4f5553, 0x4b4234, 0x2e4a3f]);
    box(0, h * .52, 0, w, h * .9, d, c); for (const s of pair) box(s * w * .3, h * .52, 0, w * .06, h * .86, d + .016, c, METAL);
    box(0, h * .97, 0, w * .4, .03, .035, ink); for (const a of pair) for (const b of pair) box(a * w * .38, .025, b * d * .34, .05, .05, .04, rubber);
    if (r() < .3) box(w * .28, h * .84, d / 2 + .012, .05, .16, .004, 0xd8d5c8);   // (a tag, and nothing on it)
  },
  tray(w, d, h, r, box) {
    const c = 0x747d82;
    box(0, .015, 0, w - .06, .03, d - .06, c);
    for (const s of pair) { box(s * (w / 2 - .02), h / 2, 0, .035, h, d, c, 0, 0, 0); box(0, h / 2, s * (d / 2 - .02), w, h, .035, c); }
    const q = r();   // (what was in somebody's pockets)
    if (q < .2) box(.08, .05, .03, .24, .05, .1, 0x2a2724, FABRIC); else if (q < .32) for (const s of pair) box(s * .1, .07, 0, .09, .08, .27, 0x2b2320);
  },
  // ---- on a wall at the height of somebody
  // tall blinds before a window that has nothing behind it but something pale; and one with a slat or two gone, where one sees that
  blindwall(w, d, h, r, box) { blinds(w, d, h, r, box, 0); },
  blindgap(w, d, h, r, box) { blinds(w, d, h, r, box, r.int(2, 4)); },
  // an advertisement one could read, if there were anything on it; and one whose face is off
  lightbox(w, d, h, r, box) {
    const z = -d / 2 + .09, c = r.pick([[0xa9b4b6, 0x93a0a3], [0xb7ae9c, 0xa39882], [0xa5b0a2, 0x8f9c8c], [0xb3a7a2, 0x9d8f8a]]), k = r.range(.25, .6);
    box(0, h / 2, z - .02, w, h, .16, 0x3a3e41, METAL); box(0, h * (1 + k) / 2 - .05, z + .063, w - .14, h * (1 - k) - .1, .008, c[0], OPAL); box(0, h * k / 2 + .05, z + .063, w - .14, h * k - .1, .008, c[1], OPAL);
  },
  boxout(w, d, h, r, box) {
    const z = -d / 2 + .09; box(0, h / 2, z - .02, w, h, .16, 0x3a3e41, METAL); box(0, h / 2, z + .062, w - .14, h - .14, .006, 0x585d5e);
    if (r() < .6) for (let k = 0; k < 4; k++) box((k - 1.5) * (w - .3) / 4, h / 2, z + .075, .04, h - .24, .04, 0x8f9596);
  },
  // a shutter, down; and what shows of one that has stopped halfway
  shutter(w, d, h, r, box) {
    const z = -d / 2 + .05; box(0, h / 2, z, w, h, .06, 0x7c8285, METAL); for (let y = .12; y < h - .2; y += .16) box(0, y, z + .035, w - .1, .1, .022, 0x8d9396, METAL, 0, .16);
    for (const s of pair) box(s * (w / 2 - .04), h / 2, z + .03, .08, h, .12, 0x565c5f, METAL); box(0, h - .12, z + .08, w, .24, .22, 0x6b7174, METAL); box(0, .05, z + .04, w - .1, .1, .07, 0x4b5053, METAL); box(0, .3, z + .06, .2, .05, .04, ink, METAL);
  },
  shuttertop(w, d, h, r, box) {
    const z = -d / 2 + .02; box(0, h / 2, z, w, h, .05, 0x7c8285, METAL); for (let y = .16; y < h - .2; y += .16) box(0, y, z + .03, w - .1, .1, .022, 0x8d9396, METAL, 0, .16); box(0, .03, z + .02, w, .09, .09, 0x4b5053, METAL); box(0, h - .12, z + .08, w, .24, .22, 0x6b7174, METAL);
  },
  // steel round a wide way through a wall, with a dark strip over it where it would say what of
  portalframe(w, d, h, r, box) {
    const z = -d / 2 + .06; for (const s of pair) { box(s * (w / 2 + .06), h / 2 + .06, z, .24, h + .12, .16, 0x6d7376, METAL); box(s * (w / 2 + .06), .3, z + .01, .26, .6, .17, 0x565c5f, METAL); }
    box(0, h + .22, z, w + .36, .44, .18, 0x2b2f32, METAL); box(0, h + .22, z + .095, w * .7, .24, .008, r() < .5 ? yellow : 0x3b4043, r() < .8 ? OPAL : 0);
  },
  // what a board stands on where there is no ceiling to hang it from
  boardposts(w, d, h, r, box) { for (const s of pair) { box(s * (w / 2 - .25), h / 2, 0, .2, h, .2, 0x6d7376, METAL); box(s * (w / 2 - .25), .03, 0, .5, .06, .4, dull, METAL); } box(0, h, 0, w - .3, .16, .16, 0x6d7376, METAL); },
  // a cradle under a tube that comes down over something (h: how high the underside of it is)
  slidefoot(w, d, h, r, box, rod) { for (const s of pair) { rod(s * (w / 2 - .06), (h + .5) / 2, 0, .08, h + .5, 0x6d7376); box(s * (w / 2 - .06), .02, 0, .3, .04, .3, dull, METAL); box(s * w * .3, h + .08, 0, w * .42, .07, .1, 0x6d7376, METAL); } box(0, h - .05, 0, w * .5, .07, .14, 0x6d7376, METAL); },
  cubicle(w, d, h, r, box) {
    const c = 0x7d8a88, z = d / 2 - .04;
    for (const s of pair) box(s * (w / 2 - .02), h / 2 + .06, 0, .035, h - .12, d - .04, c); box(0, h / 2 + .06, z, w - .04, h - .14, .035, c);
    for (const s of pair) { box(s * .36, h / 2 + .06, z + .02, .012, h - .16, .008, ink); box(s * (w / 2 - .04), .07, z, .05, .14, .05, chrome, METAL); } box(.27, 1.02, z + .03, .05, .05, .02, r() < .3 ? 0x9a2a22 : 0x3b7a4a); box(0, h - .02, z, w, .05, .05, chrome, METAL); box(0, h - .16, -.05, w - .06, .01, d - .16, 0x1a1c1e);
  },
};
function blinds(w, d, h, r, box, gone) {
  const z = -d / 2 + .06, n = Math.round(w / .25), a = r.range(.25, .7), from = r.int(1, Math.max(1, n - gone - 1)), c = r.pick([0xa8a497, 0xa8a497, 0x9aa0a0]);
  box(0, h / 2, z - .03, w, h, .04, 0x8b98a6, OPAL); frameOf(w, h, z + .02, box);
  for (let k = 0; k < n; k++) { if (gone && k >= from && k < from + gone) { if (k === from && r() < .6) box((k + .5 - n / 2) * w / n + .08, h * .42, z + .05, .22, h * .8, .012, c, 0, a, .05); continue; } box((k + .5 - n / 2) * (w - .1) / n, h / 2, z + .045, .24, h - .2, .012, c, FABRIC, a); }
  box(0, h - .07, z + .06, w, .1, .1, 0xb5b1a5);
}
const frameOf = (w, h, z, box) => { for (const s of pair) { box(s * (w / 2 - .03), h / 2, z, .07, h, .1, 0x6d7376, METAL); box(0, h / 2 + s * (h / 2 - .03), z, w, .07, .1, 0x6d7376, METAL); } };
