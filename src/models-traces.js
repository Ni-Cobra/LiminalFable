// What is left of what stood somewhere, and what bathers leave (traces.js puts them there). The same recipes as in models.js: metres,
// the origin on the floor in the middle of the place, +z into the room; what hangs on a wall has the wall at -d / 2.
const WOOD = 1, METAL = 2, FABRIC = 3, OPAL = 4, GLASS = 5, TRACE = 27;
const pair = [-1, 1], PI = Math.PI;
const ink = 0x242729, rubber = 0x141519, chrome = 0xb7bbb8, brass = 0xb29862;
const dirt = 0x1d160c;
const plastic = [0xd9d8d0, 0xd9d8d0, 0xcfd2c6, 0x4f7f86];

// The floor where a thing w by d has stood for twenty years: not walked on, so not worn, with a rim of dust and four dents.
// (clean: the colour it had, or near it; there is only a little of it to be seen)
const stood = (clean) => (w, d, h, r, box) => {
    box(0, .004, 0, w - .06, .002, d - .06, clean, TRACE);
    for (const s of pair) { if (r() < .7) box(0, .005, s * (d / 2 - .02), w - .1, .002, .07, dirt, TRACE); if (r() < .7) box(s * (w / 2 - .02), .005, 0, .07, .002, d - .1, dirt, TRACE); }
    for (const a of pair) for (const b of pair) box(a * (w / 2 - .12), .006, b * (d / 2 - .12), .085, .002, .085, dirt, TRACE, r.range(-.1, .1));
};
// The wall where something stood or hung: h high, its foot at the origin; over 1.2 m off the floor it was a picture, and there is the nail
const hung = (clean) => (w, d, h, r, box, rod) => {
    const z = .002 - d / 2, W = w - r.range(.1, .5);
    box(0, h / 2, z, W, h, .002, clean, TRACE);
    box(0, h + .012, z + .001, W, .035, .002, dirt, TRACE);
    for (const s of pair) if (r() < .7) box(s * W / 2, h / 2, z + .001, .03, h, .002, dirt, TRACE);
    if (h < 1.1) { rod(0, h - .07, z + .012, .007, .03, ink, PI / 2 - .3); if (r() < .2) box(.04, h - .3, z + .004, .012, .42, .004, 0x3a3226, 0, 0, 0); }
  };
// The chair of a cafe: bent tube, and a seat and a back of ply. up: the other way up, its seat lying on a table, which is how they are left at night
const cafechair = (up) => (w, d, h, r, box) => {
  const c = r.pick([0x9a6a3e, 0x9a6a3e, 0x7c3a2c, 0x40524c]), t = 0x55595a;
  const put = (x, y, z, W, H, D, col, m = 0, p = 0) => box(x, up ? .465 - y : y, z, W, H, D, col, m, 0, up ? -p : p);
  put(0, .45, 0, .4, .028, .39, c, WOOD); put(0, .72, -.2, .38, .17, .022, c, WOOD, -.06);
  for (const s of pair) { put(s * .175, .22, .17, .026, .45, .026, t, METAL, -.09); put(s * .175, .4, -.2, .026, .83, .026, t, METAL, -.05); put(s * .175, .425, -.01, .024, .024, .36, t, METAL); }
};

export const TRACES = {
  cafechair: cafechair(false), upchair: cafechair(true),
  stood: stood(0xe6d2a0), stoodcool: stood(0x8fb0ac), hung: hung(0xe6dcc2), hungcool: hung(0xdde6bc), hungwarm: hung(0xe0aa74),
  // One that is still there: a frame, and behind the glass a field and a sky, or water, or a wall. Nobody has straightened it
  picture(w, d, h, r, box) {
    const z = .02 - d / 2, a = r.range(-.05, .05) + (r() < .25 ? r.pick(pair) * r.range(.1, .3) : 0), W = w - .3, frame = r.pick([0x3b291a, 0x55402a, 0x8a7443]);
    const low = r.pick([0x5e6248, 0x6d5c40, 0x4c5a60]), high = r.pick([0x9fa396, 0xa89a7c, 0x8d989c]), k = r.range(.3, .6);
    const ca = Math.cos(a), sa = Math.sin(a), q = [0, 0, Math.sin(a / 2), Math.cos(a / 2)];   // (turned about its middle)
    const part = (x, y, dz, bw, bh, bd, c, m = 0) => box(ca * x - sa * y, h / 2 + sa * x + ca * y, z + dz, bw, bh, bd, c, m, 0, 0, false, q);
    for (const s of pair) { part(0, s * (h / 2 - .02), 0, W, .045, .03, frame, WOOD); part(s * (W / 2 - .02), 0, 0, .045, h, .032, frame, WOOD); }
    part(0, -h / 2 + h * k / 2, -.008, W - .06, h * k, .01, low); part(0, h / 2 - h * (1 - k) / 2, -.008, W - .06, h * (1 - k), .01, high);
    if (r() < .5) part(r.range(-.3, .3) * W, -h / 2 + h * k + .03, -.004, r.range(.05, .2), .06, .008, 0x3c4334);
    part(0, 0, .008, W - .08, h - .08, .003, 0x8fa0a0, GLASS);
  },
  // A plate let into the floor, its lid up, and the cable that went to whatever stood there
  socket(w, d, h, r, box, rod) {
    box(0, .004, 0, .17, .008, .17, 0x6c6a60, METAL); box(0, .009, 0, .12, .004, .12, rubber);
    if (r() < .6) box(-.075, .055, 0, .008, .1, .12, 0x7c7a70, METAL, 0, 0);
    let x = .02, z = .02, a = r.range(-PI, PI), turn = r.range(-.9, .9);
    const c = r.pick([0x1c1c1c, 0x1c1c1c, 0x8f8a78]);
    rod(x, .03, z, .013, .05, c);
    for (let k = r.int(4, 9); k > 0; k--) { const l = r.range(.08, .17); x += Math.sin(a) * l / 2; z += Math.cos(a) * l / 2; rod(x, .009, z, .012, l + .012, c, PI / 2, a); x += Math.sin(a) * l / 2; z += Math.cos(a) * l / 2; a += turn; turn = Math.max(-1, Math.min(1, turn + r.range(-.5, .5))); }
    box(x, .014, z, .03, .022, .045, c === 0x1c1c1c ? 0x2a2a2a : 0xa8a28e, 0, a);
  },

  // ---- the baths
  bathchair(w, d, h, r, box) {   // the white plastic chair there is one of everywhere
    const c = r.pick(plastic);
    for (const s of pair) { box(s * .215, .21, .19, .045, .42, .05, c, 0, 0, -.07); box(s * .205, .21, -.2, .045, .43, .05, c, 0, 0, .1); box(s * .255, .63, .0, .05, .03, .44, c); box(s * .255, .52, .19, .04, .22, .04, c); }
    box(0, .425, 0, .47, .035, .45, c); box(0, .405, .215, .47, .055, .03, c);
    for (const s of pair) box(s * .205, .64, -.245, .05, .42, .03, c, 0, 0, -.2);
    for (let k = -1; k <= 1; k++) box(k * .095, .63, -.243, .055, .36, .018, c, 0, 0, -.2);
    box(0, .825, -.283, .45, .06, .03, c, 0, 0, -.2);
  },
  lounger(w, d, h, r, box, rod) {   // to lie on, where there is no sun; its back up or down
    const c = r.pick(plastic), up = r() < .6 ? r.range(.35, .8) : 0, L = d - .12, W = w - .34, back = L * .36;
    for (const s of pair) { box(s * (W / 2), .29, back / 2, .045, .05, L - back, c); for (const z of [L / 2 - .15, back - L / 2 + .1]) box(s * (W / 2 - .02), .14, z, .045, .28, .06, c); }
    for (let z = L / 2 - .06; z > back - L / 2; z -= .1) box(0, .305, z, W - .03, .018, .07, c);
    const z0 = back - L / 2, n = Math.floor(back / .1);
    for (let k = 0; k < n; k++) { const t = .06 + k * .1; box(0, .305 + Math.sin(up) * t, z0 - Math.cos(up) * t, W - .03, .018, .07, c, 0, 0, up); }
    for (const s of pair) box(s * W / 2, .3 + Math.sin(up) * back / 2, z0 - Math.cos(up) * back / 2, .04, .045, back, c, 0, 0, up);
    if (up) for (const s of pair) rod(s * (W / 2 - .03), .15 + Math.sin(up) * back * .25, z0 - Math.cos(up) * back * .6, .022, .3 + Math.sin(up) * back * .5, chrome);
  },
  highchair(w, d, h, r, box, rod) {   // whoever watched the water sat up here
    const c = r.pick([0xd9d8d0, 0x4f7f86, 0xb04a34]), y = h - .55;
    for (const a of pair) for (const b of pair) rod(a * (w / 2 - .1 - (b < 0 ? 0 : .02)), y / 2, b * (d / 2 - .1), .045, y, chrome);
    for (const a of pair) { rod(a * (w / 2 - .1), .5, 0, .03, d - .2, chrome, PI / 2); rod(a * (w / 2 - .1), y - .1, 0, .03, d - .2, chrome, PI / 2); rod(a * .25, y + .24, .02, .028, .42, chrome, PI / 2); rod(a * .25, y + .12, .22, .028, .25, chrome); }
    for (let k = 1; k * .3 < y; k++) rod(0, k * .3, d / 2 - .1, .032, w - .22, chrome, PI / 2, PI / 2);
    for (const a of pair) rod(0, y - .015, a * .2, .03, w - .2, chrome, PI / 2, PI / 2);
    box(0, y + .02, 0, .5, .04, .5, c); box(0, y + .33, -.24, .48, .45, .035, c, 0, 0, -.1); box(0, y - .02, d / 2 - .06, w - .24, .03, .2, chrome, METAL);
  },
  tilebench(w, d, h, r, box, rod) {   // slats on two steel brackets, against a wall
    const n = Math.max(2, Math.round(w / 1.2));
    for (let k = 0; k < n; k++) { const x = (k / (n - 1) - .5) * (w - .4); box(x, h - .07, 0, .04, .05, d - .08, 0x8f9694, METAL); rod(x, (h - .08) / 2, d / 2 - .1, .035, h - .08, chrome); }
    for (let k = 0; k < 4; k++) box(0, h - .025, (k - 1.5) * (d - .08) / 4, w - .06, .035, (d - .08) / 4 - .02, 0x9a7a52, WOOD);
  },
  // (what follows gives way when somebody walks into it: GIVES in props.js)
  wetsign(w, d, h, r, box) {   // two leaves of yellow plastic, leaning on each other; whatever was printed on them has gone
    const y = r.pick([0xd8b21e, 0xd8b21e, 0xcf9f1c]);
    for (const s of pair) { box(0, .305, s * .1, .27, .62, .014, y, 0, 0, -s * .3); box(0, .33, s * .102, .17, .3, .016, 0xe0cd7a, 0, 0, -s * .3); for (const a of pair) box(a * .1, .02, s * .192, .05, .04, .03, ink); }
    box(0, .6, 0, .1, .035, .06, ink);
  },
  float(w, d, h, r, box) {   // a board of foam to hold on to
    const c = r.pick([0x3c78a8, 0x3c78a8, 0xc8573a, 0xd6b43a]);
    box(0, .018, -.02, .29, .035, .34, c, 0); box(0, .018, .165, .22, .035, .05, c, 0); box(0, .018, .195, .12, .035, .025, c, 0);
    box(0, .0365, .0, .15, .002, .2, 0xe8e4d8);
  },
  towel(w, d, h, r, box) {   // dropped, or put down with care
    const c = r.pick([0xb9b4a4, 0xa65f4a, 0x5d7f8a, 0xc2b27a, 0x7e8f78]);
    if (r() < .4) { for (let k = 0; k < 3; k++) box(r.range(-.01, .01), .02 + k * .034, r.range(-.01, .01), .36 - k * .008, .036, .26, c, FABRIC, r.range(-.04, .04)); return; }
    box(0, .012, 0, .62, .022, .4, c, FABRIC, r.range(-.2, .2));
    for (let k = 0; k < 4; k++) box(r.range(-.22, .2), .035 + k * .008, r.range(-.12, .12), r.range(.2, .38), r.range(.04, .07), r.range(.1, .2), c, FABRIC, r.range(-1.2, 1.2), r.range(-.25, .25));
  },
  slipper(w, d, h, r, box) {   // for the way from the changing rooms: one
    const c = r.pick([0x2f5f78, 0x23262a, 0xa4503c]), s = r.pick(pair);
    box(0, .012, -.03, .085, .024, .2, c); box(0, .012, .09, .095, .024, .08, c); box(s * .036, .038, .045, .014, .04, .07, 0x1b1c1e, 0, s * .3, .5); box(-s * .036, .038, .045, .014, .04, .07, 0x1b1c1e, 0, -s * .3, .5); box(0, .056, .055, .07, .01, .035, 0x1b1c1e);
  },
  bucket(w, d, h, r, box, rod) {
    const c = r.pick([0x35607c, 0x8f3d30, 0x5a5d58]);
    rod(0, .13, 0, .25, .24, c); rod(0, .255, 0, .285, .022, c); box(0, .268, 0, .235, .004, .235, 0x101416, 0, 0, 0, true); rod(0, .018, 0, .235, .03, c);
    rod(0, .28, .03, .009, .27, chrome, PI / 2, PI / 2 + .3);
  },
  lifering(w, d, h, r, box, rod) {   // on its hook; h: how high up the wall
    const z = .06 - d / 2, R = .27, n = 16;
    box(0, h, .012 - d / 2, .66, .72, .02, 0xb9bcb4); rod(0, h + R - .05, z - .02, .025, .12, chrome, PI / 2);
    for (let k = 0; k < n; k++) { const a = (k + .5) / n * 2 * PI, red = k % 4 === 0; box(R * Math.sin(a), h + R * Math.cos(a), z, .095, .125, .095, red ? 0xb23a2a : 0xdad6c8, 0, 0, 0, false, [0, 0, Math.sin(-a / 2 + PI / 4), Math.cos(-a / 2 + PI / 4)]); }
  },
  // ---- the sports centre
  courtwall(w, d, h, r, box) {   // the front wall of a squash court (it is behind the piece). h: how high it is
    const z = -d / 2, red = 0xa8322a;
    for (const y of [1.8, 4.57]) if (y < h - .3) box(0, y, z + .002, w, .05, .004, red);
    box(0, .215, z + .012, w, .43, .02, 0xb9bcb6, METAL); box(0, .455, z + .02, w, .05, .04, red);
    for (let x = -w / 2 + 1.25; x < w / 2; x += 1.25) box(x, .215, z + .023, .012, .42, .004, ink);
    for (let k = r.int(14, 34); k > 0; k--) { const a = r.range(.05, .13); box((r() + r() - 1) * w * .46, .6 + (h - 1.4) * r() * r(), z + .003, a, a * r.range(.7, 1.3), .002, dirt, TRACE); }
  },
  foldchairs(w, d, h, r, box, rod) {   // five of the grey ones that fold, side by side, for a public
    const c = 0x5d6265, n = Math.round(w / .5);
    for (let k = 0; k < n; k++) {
      if (r() < .05) continue;
      const x = (k - (n - 1) / 2) * .5 + r.range(-.03, .03), a = r.range(-.09, .09), z = r.range(-.03, .03), ca = Math.cos(a), sa = Math.sin(a);
      const put = (u, y, v, W, H, D, p = 0, m = METAL) => box(x + ca * u + sa * v, y, z + ca * v - sa * u, W, H, D, c, m, a, p);
      put(0, .445, .03, .4, .025, .38, .03); put(0, .74, -.19, .4, .2, .02, -.12);
      for (const s of pair) { put(s * .21, .42, -.02, .024, .9, .024, -.42); put(s * .185, .22, -.02, .024, .5, .024, .5); }
    }
  },
  // ---- the mall
  // (OPAL glows as far as the light where it hangs lets it: the ones that are on have a ghost light in front of them)
  vending(w, d, h, r, box, rod) {   // it is on, or it is not; there is nothing in it, and nothing to say what there was
    const c = r.pick([0x7c2c28, 0x2c4660, 0xb9b6aa, 0x3b4a40]), z = d / 2 - .06;
    box(0, h / 2 + .03, -.02, w - .06, h - .06, d - .1, c, METAL); box(0, .04, 0, w - .12, .08, d - .16, ink);
    box(-w * .12, h * .6, z - .02, w * .6, h * .62, .05, 0x151719); box(-w * .12, h * .6, z - .008, w * .56, h * .58, .03, 0xc9cdc6, OPAL);
    for (let k = 0; k < 5; k++) { box(-w * .12, h * (.36 + k * .115), z + .02, w * .56, .014, .03, 0x55595a, METAL); for (let j = 0; j < 5; j++) if (r() < .8) rod(-w * .12 + (j - 2) * w * .105, h * (.36 + k * .115) + .035, z + .014, .05, .008, 0x8d9294, PI / 2); }
    box(-w * .12, h * .6, z + .05, w * .6, h * .62, .006, 0x9fb4b4, GLASS);
    box(w * .33, h * .62, z, w * .15, .34, .03, ink); for (let k = 0; k < 8; k++) box(w * .33 + (k & 1 ? .025 : -.025), h * .62 + .1 - (k >> 1) * .05, z + .02, .034, .03, .012, 0xa9aaa4); box(w * .33, h * .47, z + .01, .06, .1, .03, chrome, METAL);
    box(-w * .06, h * .17, z, w * .62, .22, .02, 0x0d0e0f); box(-w * .06, h * .17 + .09, z + .02, w * .6, .05, .02, chrome, METAL);
  },
  freezer(w, d, h, r, box, rod) {   // to lean over, its glass slid half open and frost where the bags were
    box(0, h * .45, 0, w - .06, h * .82, d - .1, 0xc9ccc6); box(0, .05, 0, w - .14, .1, d - .2, ink); box(0, h * .3, 0, w - .04, .06, d - .07, 0x5c6a72, METAL);
    for (const s of pair) { box(0, h - .05, s * (d / 2 - .07), w - .04, .1, .07, 0xb6bab4, METAL); box(s * (w / 2 - .06), h - .05, 0, .07, .1, d - .1, 0xb6bab4, METAL); }
    box(0, h - .16, 0, w - .18, .02, d - .22, 0xd9e2e2, OPAL);
    for (let k = -1; k <= 1; k++) box(k * w * .28, h - .12, 0, .012, .09, d - .22, chrome, METAL);
    const x = r.range(.05, .2) * w; box(-w / 4 + x, h - .01, 0, w / 2, .012, d - .18, 0x9fb4b4, GLASS); box(-w / 4 + x + w / 4, h - .005, 0, .03, .025, d - .18, chrome, METAL);
  },
  worklamp(w, d, h, r, box, rod) {   // somebody was going to come back and finish
    const a = r.range(-.3, .3);
    for (let k = 0; k < 3; k++) { const t = a + k * 2 * PI / 3; rod(.13 * Math.sin(t), h * .28, .13 * Math.cos(t), .022, h * .62, 0xc79a26, -.42, t); }
    rod(0, h * .7, 0, .026, h * .5, 0xc79a26); box(0, h - .1, .03, .27, .2, .09, ink, METAL); box(0, h - .1, .079, .22, .15, .012, 0xffe9c4, OPAL);
    for (let k = -2; k <= 2; k++) rod(k * .045, h - .1, .1, .006, .17, chrome); rod(0, h + .03, 0, .02, .16, ink, PI / 2, PI / 2);
    let x = 0, z = -.05, t = PI + r.range(-.8, .8); for (let k = 0; k < 12; k++) { x += .07 * Math.sin(t); z += .07 * Math.cos(t); rod(x, .009, z, .012, .16, 0xb5601e, PI / 2, t); x += .07 * Math.sin(t); z += .07 * Math.cos(t); t += r.range(-.6, .6); }
  },
  floorlamp(w, d, h, r, box, rod) {   // in a room set, and on, for whoever was to imagine living there
    rod(0, .015, 0, .27, .03, brass); rod(0, h / 2, 0, .022, h - .1, brass); box(0, h - .16, 0, .36, .27, .36, 0xe8c48e, OPAL, 0, 0, true); rod(0, h - .02, 0, .34, .012, brass); rod(0, h - .3, 0, .37, .012, brass);
    let x = 0, z = -.13, t = PI + r.range(-.6, .6); for (let k = 0; k < 6; k++) { x += .08 * Math.sin(t); z += .08 * Math.cos(t); rod(x, .008, z, .009, .18, 0x3a2c20, PI / 2, t); x += .08 * Math.sin(t); z += .08 * Math.cos(t); t += r.range(-.6, .6); }
  },
  dressform(w, d, h, r, box, rod) {   // to pin a dress on: no head, no arms, one foot
    const c = r.pick([0xb7a88c, 0xb7a88c, 0x6a6660, 0x4b3a38]), a = r.range(-.5, .5), y = h - .82;
    for (let k = 0; k < 3; k++) rod(.13 * Math.sin(a + k * 2.094), .05, .13 * Math.cos(a + k * 2.094), .028, .3, 0x3b2a1e, PI / 2 + .16, a + k * 2.094);
    rod(0, y / 2 + .04, 0, .034, y, 0x3b2a1e);
    // hips, waist, chest, shoulders and a neck, in rounds of cloth three centimetres high: how far up, how wide, how deep
    const P = [[0, .285, .2], [.09, .335, .238], [.17, .335, .23], [.32, .262, .182], [.41, .28, .2], [.53, .335, .235], [.62, .352, .21], [.67, .33, .175], [.7, .23, .145], [.725, .135, .12], [.81, .108, .108]];
    for (let v = .015, k = 0; v < .8; v += .03) { while (P[k + 1][0] < v) k++; const t = (v - P[k][0]) / (P[k + 1][0] - P[k][0]); box(0, y + v, 0, P[k][1] + (P[k + 1][1] - P[k][1]) * t, .031, P[k][2] + (P[k + 1][2] - P[k][2]) * t, c, FABRIC, 0, 0, true); }
    rod(0, y + .81, 0, .1, .02, 0x3b2a1e);
  },
  trolley(w, d, h, r, box, rod) {   // (goes on its castors when it is walked into)
    const W = w / 2 - .22, D = d / 2 - .1;
    for (const s of pair) { rod(s * W, .16, 0, .032, 2 * D, chrome, PI / 2); rod(s * W, .56, -D + .02, .032, .86, chrome, -.1); rod(s * (W - .02), .52, D - .1, .02, .72, chrome, -.35); for (const t of pair) { rod(s * W, .055, t * (D - .05), .1, .03, rubber, PI / 2, PI / 2); box(s * W, .12, t * (D - .05), .04, .06, .06, 0x5b5f60, METAL); } }
    rod(0, .98, -D - .03, .032, 2 * W + .06, r.pick([0xa8322a, 0x2d5a86, 0x2f6a4a]), PI / 2, PI / 2);
    for (const y of [.42, .64, .88]) { for (const s of pair) rod(s * (W - .01), y, .02, .017, 2 * D - .06, chrome, PI / 2); rod(0, y, D - .02 + (y - .64) * .3, .017, 2 * W, chrome, PI / 2, PI / 2); rod(0, y, -D + .04, .017, 2 * W, chrome, PI / 2, PI / 2); }
    for (let k = 0; k < 7; k++) for (const s of pair) rod(s * (W - .01), .65, -D + .1 + k * (2 * D - .14) / 6, .011, .48, chrome);
    for (let k = 0; k < 4; k++) { const x = (k - 1.5) * W * .5; rod(x, .65, D - .02, .011, .48, chrome, .14); rod(x, .65, -D + .04, .011, .48, chrome); rod(x, .41, 0, .011, 2 * D - .06, chrome, PI / 2); }
  },
  mug(w, d, h, r, box, rod) { const c = r.pick([0xd9d4c4, 0xd9d4c4, 0x7c4636, 0x3f5a5c]); rod(0, .048, 0, .078, .095, c); box(0, .094, 0, .064, .004, .064, 0x1a120c, 0, 0, 0, true); box(.052, .05, 0, .03, .055, .012, c); },
  pencils(w, d, h, r, box, rod) { rod(0, .05, 0, .075, .1, r.pick([0x2b2d30, 0x6a4b36, 0x4d5b55])); for (let k = r.int(1, 4); k > 0; k--) rod(r.range(-.02, .02), .1, r.range(-.02, .02), .008, .13, r.pick([0xb8952c, 0x8c3a2c, 0x29456a]), r.range(-.22, .22), r.range(-PI, PI)); },
};
