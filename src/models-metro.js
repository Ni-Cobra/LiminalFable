// What there is in the metro (level 6), in the manner of models.js, which calls these for the names it does not know itself. Blank, like everything in
// this building: a plan of the line has lines on it and no names.
const METAL = 2, FABRIC = 3, OPAL = 4;
const PI = Math.PI, pair = [-1, 1];
const ink = 0x1f2225, chrome = 0xa9adaa, steel = 0x7d8284, dull = 0x5a6062, yellow = 0xd49a1a;

// ---- on a wall its plane is at z = -d / 2
const frame = (w, h, y, z, c, box, t = .07) => { for (const s of pair) { box(s * (w / 2 - t / 2), y, z, t, h, .06, c, METAL); box(0, y + s * (h / 2 - t / 2), z, w, t, .06, c, METAL); } };
export const METROMODELS = {
  // a handrail along a flight of steps, up to the right (L: to the left) by h over its length
  stairrail(w, d, h, r, box, rod) { rail(w, d, h, 1, box, rod); },
  stairrailL(w, d, h, r, box, rod) { rail(w, d, h, -1, box, rod); },
  // a steel box with a slot in it, its flaps folded away
  barrier(w, d, h, r, box) {
    box(0, h / 2 - .02, 0, .3, h - .1, d - .1, 0x8d9294, METAL); box(0, h - .03, 0, .34, .06, d - .04, 0x34383b, METAL); box(0, .05, 0, .34, .1, d - .02, ink);
    for (const s of pair) { box(0, h + .004, s * (d / 2 - .22), .14, .012, .2, r() < .4 ? 0x2f7a4a : 0x23282a, OPAL); box(s * .155, h * .6, 0, .012, .5, .34, 0x23272a); box(0, h * .72, s * (d / 2 - .045), .2, .18, .012, 0x1b1e20); }
  },
  ticketbooth(w, d, h, r, box) {
    box(0, .5, 0, w - .04, 1, d - .04, 0x6b7376, METAL); box(0, 1.03, 0, w, .06, d, 0x3a3f42, METAL); box(0, h - .12, 0, w, .24, d, 0x4b5154, METAL);
    for (const a of pair) for (const b of pair) box(a * (w / 2 - .04), 1.6, b * (d / 2 - .04), .06, 1.1, .06, steel, METAL);
    // (a blind, down on all sides)
    for (const s of pair) { box(0, 1.62, s * (d / 2 - .06), w - .12, 1.04, .02, 0xa39c88); box(s * (w / 2 - .06), 1.62, 0, .02, 1.04, d - .12, 0xa39c88); }
    box(0, 1.1, d / 2 - .02, .3, .08, .05, ink);
  },
  ticketmachine(w, d, h, r, box) {
    const on = r() < .45, z = d / 2 - .06;
    box(0, h / 2, -.03, w - .08, h, d - .1, r.pick([0x55646a, 0x55646a, 0x6a5a4c]), METAL); box(0, .06, .01, w - .1, .12, d - .08, ink); box(0, h - .1, z, w - .14, .14, .03, 0x2a2e30, METAL);
    box(-.14, h * .72, z, .42, .34, .03, 0x17191b, METAL); box(-.14, h * .72, z + .018, .34, .26, .008, on ? 0x33508a : 0x1a1d20, on ? OPAL : 0);
    for (let k = 0; k < 6; k++) box(.2 + (k % 2) * .12, h * .8 - (k >> 1) * .1, z + .012, .07, .055, .03, 0x9a9c98);
    box(.26, h * .55, z + .01, .16, .03, .03, ink); box(-.14, h * .4, z, .4, .16, .04, 0x23272a, METAL); box(-.14, h * .4, z + .02, .34, .1, .02, 0x0b0c0d); box(.26, h * .43, z + .01, .06, .06, .03, chrome, METAL);
  },
  // two rails, and what they lie on (3 m of them)
  rails(w, d, h, r, box) {
    for (let x = -w / 2 + .3; x < w / 2; x += .6) box(x, .03, 0, .24, .1, 2.35, 0x3a332c, 0, r.range(-.02, .02));
    for (const s of pair) { box(0, .12, s * .72, w, .1, .03, 0x4a413a, METAL); box(0, .175, s * .72, w, .035, .07, 0x8d8f8f, METAL); box(0, .08, s * .72, w, .02, .13, 0x3d3733, METAL); }
    box(0, .2, 1.18, w, .07, .1, 0x8a7a4a); for (let x = -w / 2 + .75; x < w / 2; x += 1.5) box(x, .12, 1.18, .1, .14, .08, 0x5a3b30);
  },
  signal(w, d, h, r, box, rod) {
    rod(0, h / 2, 0, .06, h, dull); box(.04, h - .2, 0, .16, .62, .26, ink, METAL);
    const red = r() < .8; box(.125, h - .06, 0, .012, .13, .13, red ? 0xd03020 : 0x24120f, red ? OPAL : 0); box(.125, h - .32, 0, .012, .13, .13, red ? 0x10221a : 0x40c080, red ? 0 : OPAL);
  },
  coachseat(w, d, h, r, box) {
    const c = 0x3a4a5e, n = Math.round(w / .5);
    box(0, h / 2 - .06, -.02, w, h - .12, d - .1, 0x55585a, METAL);
    for (let k = 0; k < n; k++) { const x = (k + .5 - n / 2) * .5; box(x, h - .03, .01, .47, .1, .46, c, FABRIC); box(x, h + .3, -.19, .47, .55, .09, c, FABRIC, 0, -.1); }
    for (const s of pair) box(s * (w / 2 - .01), h + .16, .02, .03, .5, .44, chrome, METAL);
  },
  // the front of a train, which is flat: a door nobody goes through, a window either side, two lamps, both out, and what it was coupled by
  coachend(w, d, h, r, box, rod) {
    const z = -d / 2 + .02;
    box(0, h / 2, z, .9, h, .05, 0x6d6a60, METAL); box(0, h * .66, z + .03, .62, .8, .01, 0x0a0c0f); for (const s of pair) { box(s * .47, h / 2, z + .02, .035, h, .05, ink); box(s * (w / 2 - .4), .34, z + .03, .34, .24, .08, 0x33373a, METAL); rod(s * (w / 2 - .4), .34, z + .08, .19, .05, 0x8f948f, PI / 2); box(s * (w / 2 - .06), h / 2, z + .02, .07, h, .06, 0x55524a, METAL); }
    box(0, -.32, z + .2, .5, .3, .42, 0x25282a, METAL); box(0, -.3, z + .45, .2, .2, .25, 0x3a3e40, METAL); box(0, -.02, z + .06, w, .09, .14, 0x25282a, METAL); rod(.62, -.5, z + .15, .06, .5, ink); box(0, h - .08, z + .03, .7, .16, .06, ink, METAL); box(0, h - .08, z + .065, .58, .1, .008, r() < .15 ? yellow : 0x1b1e20, r() < .5 ? OPAL : 0);
  },
  // the end of a tunnel: a door of steel as wide as it, shut, with ribs across it and a wheel nobody has turned in years
  bulkhead(w, d, h, r, box, rod) {
    const z = -d / 2 + .1, n = Math.max(2, Math.round(w / 1.6));
    box(0, h / 2, z, w, h, .2, 0x4a4f50, METAL); for (let y = .5; y < h; y += .95) box(0, y, z + .14, w, .14, .1, 0x5d6364, METAL);
    for (let k = 0; k <= n; k++) box((k / n - .5) * (w - .2), h / 2, z + .16, .16, h, .14, 0x5d6364, METAL);
    for (const s of pair) box(s * .012, h / 2, z + .11, .02, h, .03, ink); box(0, .18, z + .14, w, .36, .12, yellow); for (let x = -w / 2 + .3; x < w / 2; x += .6) box(x, .18, z + .204, .26, .34, .004, ink, 0, 0, 0);
    box(.55, 1.15, z + .27, .62, .08, .62, 0x8a2a20, METAL, 0, PI / 2, true); rod(.55, 1.15, z + .22, .07, .2, steel, PI / 2);
  },
  // the line, and others that cross it, on a sheet of enamel: where they go it does not say
  linemap(w, d, h, r, box) {
    const z = -d / 2 + .03, W = w - .2, H = h - .2;
    box(0, h / 2, z, w - .04, h, .04, 0x6a6f70, METAL); box(0, h / 2, z + .022, w - .12, h - .08, .006, 0xc9c8bd);
    const n = r.int(3, 5);
    for (let k = 0; k < n; k++) {
      const c = [0xa03426, 0x2c4f86, 0x3a7048, 0xb48a22, 0x6b3c78][k], y0 = h / 2 + (((k + .5) / n) - .5) * H * .9, y1 = h / 2 + (r() - .5) * H * .8, x = (r() - .5) * W * .6, a = -W / 2 + .06, b = r.range(.25, .47) * W;
      box((a + x) / 2, y0, z + .028, x - a, .035, .004, c); box(x, (y0 + y1) / 2, z + .028, .035, Math.abs(y1 - y0) + .035, .004, c); if (b > x) box((x + b) / 2, y1, z + .028, b - x, .035, .004, c);
      for (let q = a + .1; q < b; q += r.range(.16, .3)) box(q, q < x ? y0 : y1, z + .032, .05, .05, .005, 0xe4e2d6);
    }
  },
  // a poster in a steel frame, bleached until there is only the paper of it; and a frame with what was pasted there before, torn off
  metroposter(w, d, h, r, box) {
    const z = -d / 2 + .02, c = r.pick([0x8a8b80, 0x93887a, 0x7d8886, 0x8b7f7f]), y = h / 2 + .55, H = h - .75, k = r.range(.3, .7);
    box(0, y, z, w - .1, H, .02, c); box(0, y - H / 2 + H * k / 2, z + .012, w - .16, H * k, .004, r.pick([0x6f7a78, 0x7a6d60, 0x74786a])); frame(w, H + .1, y, z + .02, 0x5e6466, box);
  },
  posterbare(w, d, h, r, box) {
    const z = -d / 2 + .02, y = h / 2 + .55, H = h - .75;
    box(0, y, z, w - .1, H, .02, 0x4d4a43); for (let k = 0; k < 6; k++) { const a = r.range(.2, .9), b = r.range(.15, .7); box((r() - .5) * (w - .2 - a), y + (r() - .5) * (H - b), z + .011 + k * .001, a, b, .003, r.pick([0x8d887a, 0x77736a, 0x9a9385, 0x5f5b52])); } frame(w, H + .1, y, z + .02, 0x5e6466, box);
  },
  // a steel cupboard full of switches, humming or not
  cabinet(w, d, h, r, box) {
    const c = r.pick([0x6c7470, 0x5f686b, 0x72695a]);
    box(0, h / 2 + .03, 0, w - .03, h - .06, d - .06, c, METAL); box(0, .04, 0, w - .06, .08, d - .1, ink);
    const n = w > .7 ? 2 : 1; for (let k = 0; k < n; k++) { const x = (k + .5 - n / 2) * (w / n - .02); box(x, h / 2 + .04, d / 2 - .02, w / n - .06, h - .2, .02, c, METAL); box(x + (k ? -1 : 1) * (w / n / 2 - .1), h * .52, d / 2, .03, .16, .03, ink); for (let q = 0; q < 5; q++) box(x, .3 + q * .05, d / 2 - .006, w / n - .22, .014, .012, ink); box(x, h * .74, d / 2 - .006, .1, .1, .008, yellow); }
    for (let k = 0; k < 3; k++) box(-w * .2 + k * .1, h * .88, d / 2 - .004, .035, .035, .014, [0x3b8a4e, 0x9a2a22, 0x9a7a22][k], r() < .35 ? OPAL : 0);
  },
  cabinetwall(w, d, h, r, box, rod) {
    const z = -d / 2 + .1; box(0, h / 2, z, w * .62, h, .2, 0x70766f, METAL); box(0, h / 2, z + .102, w * .56, h - .08, .012, 0x7b8179, METAL); box(w * .22, h * .5, z + .12, .03, .1, .03, ink); box(0, h * .78, z + .11, .11, .1, .006, yellow);
    for (const s of [-.12, 0, .12]) rod(s, h + .45, z - .04, .032, .9, dull);
  },
  pump(w, d, h, r, box, rod) {
    const c = 0x3f5d58; box(0, .09, 0, w - .2, .18, d - .3, 0x6a6a64);
    box(-.1, .5, 0, .5, .8, .5, c, METAL, 0, PI / 2, true); box(-.1, .5, .46, .34, .2, .34, dull, METAL, 0, PI / 2, true); box(-.1, .95, -.05, .22, .14, .3, 0x4a5a58, METAL);
    box(.42, .55, 0, .36, .74, .4, 0x7a4a30, METAL); rod(.42, h * .8 + .25, 0, .13, .9, 0x5d4a3a); rod(.42, .32, .45, .13, .8, 0x5d4a3a, PI / 2); box(.42, h, 0, .3, .05, .3, 0x9a2a22, METAL, 0, 0, true);
  },
};
// on brackets off the wall, over steps that rise by h over w
function rail(w, d, h, s, box, rod) {
  const t = Math.atan2(h, w), L = w / Math.cos(t), z = -d / 2 + .09;
  box(0, .9, z, .05, .05, L + .02, chrome, METAL, PI / 2, -s * t);
  for (let x = -w / 2 + .25; x < w / 2; x += 1) box(x, .86 + s * x * h / w, z - .04, .03, .05, .08, dull, METAL);
}
