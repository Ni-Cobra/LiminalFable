// The furniture of the playground's gardens and of its school (models.js has how these are written, and hands them on). Everything
// in the school is the size of somebody a metre high, but for the board and the teacher's desk. There is nothing to read on any of it.
const WOOD = 1, METAL = 2, FABRIC = 3;
const ink = 0x242729, chrome = 0xb7bbb8, beech = 0xb08a58, tube = 0x4a5054, white = 0xdcd8cc;
const pair = [-1, 1], PI = Math.PI;
const PAINTS = [0xa8362a, 0x2c5a92, 0xc39a30, 0x3f7a45];

export const PLAYMODELS = {
  trunk() {}, post() {},   // (drawn by growth.js, and by `swingframe`: these are only what is solid of them)
  // ---- the gardens
  parkbench(w, d, h, r, box, rod) {
    for (const s of pair) {
      const x = s * (w / 2 - .28);
      box(x, h / 2 - .02, -.02, .05, h - .04, .36, ink, METAL); box(x, h + .2, -d / 2 + .07, .05, .46, .05, ink, METAL, 0, -.16);
      box(x, h + .17, .02, .05, .035, .36, ink, METAL); box(x, h + .08, .18, .045, .2, .035, ink, METAL);
    }
    for (let k = 0; k < 4; k++) box(0, h - .015, -.14 + k * .105, w - .1, .032, .088, 0x5f6b4a, WOOD);
    for (let k = 0; k < 3; k++) box(0, h + .13 + k * .13, -d / 2 + .1 - k * .022, w - .1, .1, .028, 0x5f6b4a, WOOD, 0, -.16);
  },
  // two trestles of pipe and a bar between them, and four chains for each seat that there is
  swingframe(w, d, h, r, box, rod) {
    const X = w / 2 - .25, Z = d / 2 - .3, a = Math.atan2(Z, h), L = Math.hypot(Z, h);
    for (const s of pair) { for (const t of pair) rod(s * X, h / 2, t * Z / 2, .06, L, 0x8c3a2c, -t * a); rod(s * X, h * .42, 0, .04, Z * 1.1, 0x8c3a2c, PI / 2); }
    rod(0, h, 0, .07, w - .4, 0x8c3a2c, PI / 2, PI / 2);
  },
  // h: how high it hangs over the ground. (It is hung from 2.2 m: `hang` in props.js)
  swingseat(w, d, h, r, box, rod) {
    box(0, h, 0, .44, .03, .17, ink, 0);
    for (const s of pair) { rod(s * .2, (h + 2.2) / 2, 0, .013, 2.2 - h, 0x9a9f9c); rod(s * .2, 2.18, 0, .05, .06, chrome, 0, PI / 2); if (h > 1) rod(s * .2, 2.27, 0, .08, .05, 0x9a9f9c, PI / 2, PI / 2); }
  },
  seesaw(w, d, h, r, box, rod) {
    const c = r.pick(PAINTS), a = r.pick(pair) * Math.asin(Math.min(.9, (h - .06) / (w / 2 - .1)) * .8);
    box(0, h * .3, 0, .3, h * .6, .28, tube, METAL); rod(0, h * .62, 0, .07, .42, chrome, PI / 2);
    // (one end of it is on the ground, though there is nobody on either)
    const co = Math.cos(a), si = Math.sin(a), n = 6;
    for (let k = 0; k < n; k++) { const t = (k + .5 - n / 2) * (w - .2) / n; box(t * co, h * .68 + t * si, 0, (w - .2) / n + .05, .05, .24, c, WOOD); }
    for (const s of pair) { const t = s * (w / 2 - .5), y = h * .68 + t * si; rod(t * co, y + .17, 0, .028, .3); rod(t * co, y + .3, 0, .028, .34, chrome, PI / 2); box((t + s * .24) * co, y + .05 + s * si * .24, 0, .28, .05, .24, ink, FABRIC); }
  },
  picket(w, d, h, r, box) {
    const n = Math.round(w / .125);
    for (let k = 0; k < n; k++) { const x = (k + .5) / n * w - w / 2, q = r() < .03 ? .16 : 0; box(x + q * .3, h * .5 + .03, .02, .068, h - .02 + .06 * (k & 1), .018, 0xe0ddd0, 0, 0, 0); }
    for (const y of [.2, h - .16]) box(0, y, -.005, w, .055, .03, 0xcfcbbd, 0);
  },
  kerb(w, d, h, r, box) {
    for (const s of pair) { box(0, h * .5 + .03, s * (d / 2 + .06), w + .24, h + .06, .12, 0x8a6a44, WOOD); box(s * (w / 2 + .06), h * .5 + .03, 0, .12, h + .058, d, 0x8a6a44, WOOD); }
  },
  // ---- what else there is indoors
  // small chairs put one in another, not quite straight
  playstack(w, d, h, r, box) {
    const n = Math.max(3, Math.round((h - .55) / .09)), c = PAINTS[r.int(0, 3)], mixed = r() < .4;
    for (let k = 0; k < n; k++) {
      const x = r.range(-.012, .012), y = k * .09, a = r.range(-.09, .09), col = mixed ? PAINTS[r.int(0, 3)] : c, co = Math.cos(a), si = Math.sin(a);
      const at = (u, v) => [x + u * co + v * si, v * co - u * si];
      box(x, y + .36, 0, .32, .022, .31, col, 0, a);
      const [bx, bz] = at(0, -.155); box(bx, y + .55, bz, .31, .12, .018, col, 0, a, -.12);
      for (const s of pair) { const [px, pz] = at(s * .135, -.14); box(px, y + .46, pz, .018, .24, .018, tube, METAL, a, -.06); if (!k) for (const t of pair) { const [lx, lz] = at(s * .135, t * .125); box(lx, .175, lz, .019, .35, .019, tube, METAL, a); } }
    }
  },
  // a puppet theatre with its curtain shut
  playtheatre(w, d, h, r, box, rod) {
    const W = Math.min(w - .2, 1.7), z = 0, c = PAINTS[r.int(0, 2)], cloth = r.pick([0x7a2420, 0x7a2420, 0x23345c]);
    for (const s of pair) { box(s * (W / 2 - .09), h / 2 - .1, z, .18, h - .2, .07, c, WOOD); box(s * (W / 2 - .09), .02, z, .2, .04, .52, c, WOOD); box(s * (W / 2 + .2), h / 2 - .14, z - .14, .4, h - .3, .045, PAINTS[3], WOOD, s * .6); }
    box(0, .42, z + .01, W - .36, .84, .05, c, WOOD); box(0, .86, z + .05, W - .3, .05, .16, beech, WOOD);
    box(0, h - .29, z, W, .28, .08, c, WOOD);
    for (let k = 0; k < 7; k++) box((k - 3) * W / 7.2, h - .14 + (3 - Math.abs(k - 3)) * .035, z, W / 7, .1 + (3 - Math.abs(k - 3)) * .02, .065, c, WOOD);
    const y0 = .88, y1 = h - .42, n = 14, e = (W - .36) / n;
    for (let k = 0; k < n; k++) box((k + .5 - n / 2) * e, (y0 + y1) / 2, z - .01 + (k % 2) * .028, e * 1.2, y1 - y0, .02, cloth, FABRIC, (k % 2 ? .35 : -.35));
    rod(0, y1 + .01, z + .01, .018, W - .34, 0xb29862, PI / 2, PI / 2);
    for (let k = 0; k < n; k++) box((k + .5 - n / 2) * e, y1 - .05, z + .045, e * .9, .09, .012, 0xb29862, FABRIC);
    for (const [k, s] of [[0, -.3], [1, .05], [2, .32]]) rod(s * W * .5, .45 + k * .06, z + .04, .17 - k * .02, .012, PAINTS[(k + 1) % 4], PI / 2);
  },
  // a table of sand, raked by nobody, a bucket left in it
  playsand(w, d, h, r, box, rod) {
    const X = w / 2 - .06, Z = d / 2 - .06, c = PAINTS[r.int(0, 3)];
    for (const s of pair) { box(0, h - .08, s * Z, 2 * X + .08, .18, .07, beech, WOOD); box(s * X, h - .08, 0, .07, .179, 2 * Z - .06, beech, WOOD); for (const t of pair) box(s * (X - .05), (h - .17) / 2, t * (Z - .05), .07, h - .17, .07, beech, WOOD); }
    box(0, h - .12, 0, 2 * X - .04, .09, 2 * Z - .04, 0xc4ab78, FABRIC);
    for (let k = r.int(3, 6); k > 0; k--) box(r.range(-.7, .7) * X, h - .085, r.range(-.6, .6) * Z, r.range(.14, .3), r.range(.05, .11), r.range(.14, .28), 0xcbb384, FABRIC, r.range(0, 3), 0, true);
    const bx = r.range(-.6, .6) * X, bz = r.range(-.5, .5) * Z;
    rod(bx, h - .02, bz, .14, .14, c); rod(bx, h + .052, bz, .155, .012, c);
    box(-bx, h - .06, -bz, .05, .014, .22, PAINTS[r.int(0, 3)], 0, r.range(0, 3), .15);
  },
  // shoes on their rack, hardly a pair of them
  playshoes(w, d, h, r, box, rod) {
    const n = Math.floor((w - .1) / .2);
    for (const s of pair) box(s * (w / 2 - .02), h / 2, 0, .03, h, d - .12, beech, WOOD);
    for (let k = 0; k < 3; k++) {
      const y = .1 + k * (h - .18) / 2;
      for (const t of pair) rod(0, y, t * .09, .02, w - .06, chrome, PI / 2, PI / 2);
      for (let q = 0; q < n; q++) if (r() < .62) {
        const x = (q + .5 - n / 2) * .2, c = r.pick([...PAINTS, 0xd8d5cc, ink, 0x6a4a38]), a = r.range(-.25, .25), two = r() < .55;
        for (const s of two ? pair : [r.pick(pair)]) { box(x + s * .044, y + .035, 0, .068, .048, .17, c, FABRIC, a); box(x + s * .044, y + .014, 0, .074, .018, .178, 0xd8d5cc, 0, a); box(x + s * .044, y + .064, -.03, .06, .022, .08, ink, FABRIC, a); }
      }
    }
    box(0, h + .012, 0, w - .02, .024, d - .1, beech, WOOD);
  },
  // a boat to sit in and rock: two hulls of a curve, a seat at either end
  playboat(w, d, h, r, box) {
    const c = PAINTS[r.int(0, 2)], n = 9, L = w - .15;
    for (let k = 0; k < n; k++) {
      const t = (k + .5) / n * 2 - 1, x = t * L / 2, lift = t * t * .2, a = Math.atan(.4 * t / (L / 2)), q = [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
      for (const s of pair) { box(x, .2 + lift, s * .28, L / n + .03, .3, .035, c, WOOD, 0, 0, false, q); box(x, .36 + lift, s * .28, L / n + .03, .04, .06, white, WOOD, 0, 0, false, q); box(x, .03 + lift, s * .28, L / n + .03, .05, .07, beech, WOOD, 0, 0, false, q); }
      box(x, .09 + lift, 0, L / n + .02, .03, .56, beech, WOOD, 0, 0, false, q);
    }
    for (const s of pair) { box(s * (L / 2 - .2), .32, 0, .2, .035, .54, beech, WOOD); box(s * (L / 2 + .02), .42, 0, .045, .3, .56, c, WOOD, 0, 0, false, [0, 0, Math.sin(-s * .2), Math.cos(.2)]); }
  },
  // a long sink at the height of a chair, paint in it and round it
  playsink(w, d, h, r, box, rod) {
    const X = w / 2 - .04;
    box(0, h - .16, 0, 2 * X, .05, d - .1, white); for (const s of pair) { box(0, h - .07, s * (d / 2 - .07), 2 * X, .15, .04, white); box(s * (X - .02), h - .07, 0, .04, .149, d - .16, white); }
    for (const s of pair) { box(s * (X - .12), (h - .18) / 2, 0, .06, h - .18, d - .16, chrome, METAL); }
    box(0, h + .14, -d / 2 + .03, 2 * X, .3, .03, white);
    for (let k = -1; k <= 1; k++) { rod(k * X * .6, h + .09, -d / 2 + .1, .03, .12, chrome, PI / 2); rod(k * X * .6, h + .05, -d / 2 + .155, .026, .07, chrome); box(k * X * .6, h + .13, -d / 2 + .09, .08, .016, .02, k ? 0x2c5a92 : 0xa8362a, METAL); }
    for (let k = r.int(9, 18); k > 0; k--) { const x = r.range(-X, X) * .9, D = r.range(.03, .12); rod(x, r() < .7 ? h - .133 : h + .003, r() < .7 ? r.range(-.12, .12) : d / 2 - .07, D * (r() < .7 ? 1 : .35), .004, PAINTS[r.int(0, 3)]); }
    for (let k = r.int(1, 4); k > 0; k--) { const x = r.range(-X, X) * .8; rod(x, h + .06, -d / 2 + .075, .07, .1, PAINTS[r.int(0, 3)]); box(x + .02, h + .14, -d / 2 + .075, .01, .14, .01, beech, WOOD, 0, 0, false, [0, 0, -Math.sin(.12), Math.cos(.12)]); }
  },
  // where somebody very small was changed
  playchange(w, d, h, r, box, rod) {
    const c = r.pick([0x86a9a4, 0xc7b27a, 0x9aa6c0]);
    box(0, h * .5 - .04, 0, w - .08, h - .12, d - .1, white); box(0, .03, 0, w - .14, .06, d - .16, ink);
    for (let k = 0; k < 3; k++) { const x = (k - 1) * (w - .12) / 3; box(x, h * .5 - .04, d / 2 - .045, (w - .12) / 3 - .02, h - .22, .012, 0xc9c5ba); box(x + .12, h * .66, d / 2 - .03, .016, .1, .016, chrome, METAL); }
    box(0, h - .08, 0, w - .02, .04, d - .04, beech, WOOD); box(0, h - .02, 0, w - .3, .09, d - .16, c, FABRIC);
    for (const s of pair) box(s * (w / 2 - .09), h + .03, 0, .12, .12, d - .14, c, FABRIC);
    rod(w * .18, h + .05, -.08, .09, .05, white); box(-w * .2, h + .055, .06, .3, .05, .24, 0xd9d6cc, FABRIC, r.range(-.5, .5));
  },
  // a chest of dressing-up clothes, its lid back and half of them over the side
  playdress(w, d, h, r, box, rod) {
    const c = PAINTS[r.int(0, 3)], X = w / 2 - .1, Z = d / 2 - .18, top = h - .22, hues = [0x7a2a6a, 0xc39a30, 0xa8362a, 0x2c5a92, 0x3f7a45, 0xdcd8cc, 0xd98c94];
    for (const s of pair) { box(0, top / 2 + .03, s * Z, 2 * X, top, .04, c, WOOD); box(s * X, top / 2 + .03, 0, .04, top - .002, 2 * Z - .03, c, WOOD); for (const t of pair) box(s * (X - .06), .02, t * (Z - .06), .08, .04, .08, ink); }
    box(0, .07, 0, 2 * X - .03, .03, 2 * Z - .03, c, WOOD); box(0, top + .2, -Z - .11, 2 * X + .03, .36, .035, c, WOOD, 0, -.45);
    for (let k = 0; k < 22; k++) box(r.range(-.75, .75) * X, top - .12 + r.range(0, .16), r.range(-.65, .65) * Z, r.range(.16, .34), r.range(.04, .1), r.range(.12, .26), r.pick(hues), FABRIC, r.range(-PI, PI), r.range(-.3, .3));
    for (let k = r.int(2, 3); k > 0; k--) { const x = r.range(-.7, .7) * X, col = r.pick(hues); box(x, top + .02, Z, .16, .05, .14, col, FABRIC); box(x + .02, top - .15, Z + .05, .13, .34, .02, col, FABRIC, r.range(-.2, .2), -.05); }
    rod(X * .3, top + .14, 0, .28, .014, 0x26262a, .12); rod(X * .3, top + .22, 0, .14, .15, 0x26262a, .12);   // (a tall hat)
  },
  // an easel with its paper, and on the paper one shape
  playeasel(w, d, h, r, box, rod) {
    for (const s of pair) { for (const t of pair) box(s * .3, h / 2 - .02, t * .13, .032, h - .02, .032, beech, WOOD, 0, -t * .22); box(s * .3, h - .03, 0, .05, .05, .07, ink, METAL); }
    for (const t of pair) {
      box(0, h * .66, t * (.13 - .11 * 1) + t * .02, .66, .64, .016, beech, WOOD, 0, -t * .22);
      box(0, h * .66, t * .052, .54, .5, .004, 0xe4e1d6, 0, 0, -t * .22);
      box(0, h * .34, t * .14, .68, .025, .07, beech, WOOD);
    }
    const c = PAINTS[r.int(0, 3)], a = r.range(-.12, .12), D = r.range(.16, .28);
    box(a, h * .66 + .03, .065, D, D * r.range(.6, 1), .002, c, 0, 0, -.22); box(a + .05, h * .66 - .11, .09, .03, .11, .002, c, 0, 0, -.22);
    for (let k = -1; k <= 1; k++) rod(k * .18, h * .34 + .06, .15, .055, .09, PAINTS[(k + 4) % 4]);
  },
  // the mats they were made to sleep on, rolled and stacked
  playrolls(w, d, h, r, box, rod) {
    const R = .085, n = Math.floor((w - .1) / (2 * R)), rows = Math.max(1, Math.round((h - .12) / (1.75 * R)));
    for (const s of pair) { box(0, .05, s * (d / 2 - .14), w - .06, .04, .05, beech, WOOD); box(s * (w / 2 - .03), h * .38, 0, .03, h * .76, d - .18, beech, WOOD); }
    for (let row = 0; row < rows; row++) for (let k = 0; k < n - (row % 2); k++) if (row < rows - 1 || r() < .5) {
      const x = (k + .5 - (n - (row % 2)) / 2) * 2 * R, y = .15 + row * 1.72 * R, c = r.pick([0x3c6fae, 0xa8362a, 0x3f7a45, 0xc39a30]), z = r.range(-.03, .03);
      rod(x, y, z, 2 * R - .008, d - .28, c, PI / 2); rod(x, y, z + (d - .28) / 2, R, .012, 0x2e2e30, PI / 2);
    }
  },
  // ---- the school
  pupil(w, d, h, r, box, rod) {
    box(0, h - .014, 0, w - .06, .028, d - .04, r() < .5 ? beech : 0xc2a878, WOOD); box(0, h - .1, -.02, w - .16, .1, d - .14, 0x6d7471, METAL);
    for (const s of pair) { box(s * (w / 2 - .09), h / 2 - .02, .0, .032, h - .05, .032, tube, METAL); box(s * (w / 2 - .09), .02, 0, .036, .03, d - .1, tube, METAL); }
  },
  smallchair(w, d, h, r, box) {
    const c = PAINTS[r.int(0, 3)], y = h * .56;
    box(0, y, 0, .32, .024, .31, c); box(0, h - .07, -.155, .31, .15, .02, c, 0, 0, -.12);
    for (const s of pair) { box(s * .135, (y - .01) / 2, .115, .019, y, .019, tube, METAL); box(s * .135, h * .47, -.135, .019, h * .94, .019, tube, METAL, 0, -.05); }
  },
  // for somebody else altogether; and on it, sometimes, a globe with nothing on it but sea
  teacher(w, d, h, r, box, rod) {
    box(0, h - .025, 0, w - .02, .05, d - .06, 0x7c5a36, WOOD); box(0, h * .56, d / 2 - .1, w - .14, h * .68, .03, 0x7c5a36, WOOD);
    for (const s of pair) box(s * (w / 2 - .24), h / 2 - .03, 0, .4, h - .07, d - .16, 0x6a4c2e, WOOD);
    const q = r();
    if (q < .5) {
      const x = r.pick(pair) * w * .3, y = h + .3;
      rod(x, h + .015, 0, .19, .03, 0x4a3524); rod(x, h + .07, 0, .03, .1, 0xa8905a);
      box(x, y, 0, .32, .32, .32, 0x3c6f86, 0, .4, .41, 2);
      for (let k = 0; k < 7; k++) { const a = -.45 + k * .5, f = (a + PI / 2) / 2; box(x + .18 * Math.sin(a), y - .18 * Math.cos(a), 0, .012, .1, .022, 0xa8905a, METAL, 0, 0, false, [0, 0, Math.sin(f), Math.cos(f)]); }
    } else if (q < .75) { rod(w * .2, h + .055, .05, .08, .11, PAINTS[r.int(0, 3)]); for (let k = 0; k < 3; k++) rod(w * .2 + .014 * (k - 1), h + .11, .05 + .01 * (k % 2), .008, .15, PAINTS[k], .1 * (k - 1)); }
    else box(-w * .2, h + .03, .02, .22, .06, .3, 0x8d8f86, 0, .2);
  },
  // the frame of a board, its ledge, a cloth, and dust. (What is on it: `sheet` in growth.js)
  board(w, d, h, r, box, rod) {
    const y = .75, z = -d / 2 + .02;
    for (const s of pair) { box(0, y + (s > 0 ? h : 0), z, w + .1, .05, .05, beech, WOOD); box(s * (w / 2 + .025), y + h / 2, z, .05, h, .05, beech, WOOD); }
    box(0, y + h / 2, z - .014, w, h, .012, 0x1c2620); box(0, y - .02, z + .07, w * .9, .018, .11, beech, WOOD);
    box(r.range(-.3, .3) * w, y + .015, z + .075, .14, .045, .06, 0xb9b2a0, FABRIC, .2);
    for (let k = r.int(1, 4); k > 0; k--) rod(r.range(-.42, .42) * w, y - .004, z + r.range(.05, .1), .012, r.range(.02, .07), 0xe9e7de, PI / 2, r.range(0, 3));
  },
  // ---- twelve marks, and nothing to point at them
  blindclock(w, d, h, r, box, rod) {
    const z = -d / 2;
    rod(0, 0, z + .03, .36, .06, 0x2f3334, PI / 2); rod(0, 0, z + .055, .325, .02, 0xe6e3d8, PI / 2);
    for (let k = 0; k < 12; k++) { const a = k * PI / 6; box(.133 * Math.sin(a), .133 * Math.cos(a), z + .067, .008, k % 3 ? .018 : .034, .004, ink, 0, 0, 0, false, [0, 0, -Math.sin(a / 2), Math.cos(a / 2)]); }
    rod(0, 0, z + .068, .016, .012, ink, PI / 2);
  },
  // a cupboard with no doors, and in it the same toy fifteen times
  toyshelf(w, d, h, r, box, rod) {
    const n = Math.round(w / .4), m = 3, cw = (w - .04) / n, ch = (h - .05) / m, kind = r.int(0, 2), c = PAINTS[r.int(0, 3)], gap = r.int(0, n * m * 3);
    box(0, h / 2, -d / 2 + .02, w - .02, h, .02, beech, WOOD);
    for (const s of pair) box(s * (w / 2 - .016), h / 2, 0, .026, h, d - .06, beech, WOOD);
    for (let k = 0; k <= m; k++) box(0, .02 + k * ch, 0, w - .03, .024, d - .06, beech, WOOD);
    for (let a = 0; a < n; a++) for (let b = 0; b < m; b++) {
      if (a + b * n === gap) continue;
      const x = -w / 2 + .02 + (a + .5) * cw, y = .035 + b * ch;
      if (kind === 0) {   // a bear, facing the front
        box(x, y + .075, .02, .13, .15, .11, 0x8a6238, FABRIC); rod(x, y + .195, .03, .125, .1, 0x8a6238, PI / 2);
        for (const s of pair) { box(x + s * .045, y + .25, .02, .045, .045, .04, 0x8a6238, FABRIC); }
      } else if (kind === 1) {   // a duck on wheels
        box(x, y + .09, 0, .1, .09, .17, 0xc9a22c); box(x, y + .175, .06, .08, .085, .09, 0xc9a22c); box(x, y + .17, .115, .04, .018, .04, 0xc4582a);
        for (const t of pair) box(x, y + .025, t * .05, .13, .05, .05, c);
      } else {   // a ring on a ring on a ring
        for (let k = 0; k < 4; k++) rod(x, y + .025 + k * .045, 0, .19 - k * .035, .04, PAINTS[k]); 
      }
    }
  },
  lowlockers(w, d, h, r, box) {
    const n = Math.round(w / .3), c = r.pick([0x5b7f88, 0x8a9a7c, 0xa98f5c]), e = (w - .02) / n;
    box(0, h / 2 + .03, -.02, w - .02, h - .06, d - .06, 0x84888a, METAL); box(0, .03, -.03, w - .06, .06, d - .1, ink);
    for (let k = 0; k < n; k++) {
      const x = -w / 2 + .01 + (k + .5) * e, a = r() < .05 ? .7 : 0;
      box(x - (a ? e * .12 : 0), h / 2 + .03, d / 2 - .045 + (a ? .09 : 0), e - .018, h - .1, .016, c, METAL, -a);
      for (let q = 0; q < 2; q++) box(x, h - .13 - q * .035, d / 2 - .034, e * .5, .01, .006, ink, METAL);
      if (!a) box(x + e * .32, h * .5, d / 2 - .03, .018, .06, .016, chrome, METAL);
    }
  },
  // bars to climb from the floor to nothing, against a wall
  wallbars(w, d, h, r, box, rod) {
    const n = Math.round(w), tall = 2.3;
    for (let k = 0; k <= n; k++) box(-w / 2 + .04 + k * (w - .08) / n, tall / 2, -d / 2 + .1, .035, tall, .13, beech, WOOD);
    for (let y = .18; y < tall; y += .16) for (let k = 0; k < n; k++) if (r() > .02) rod(-w / 2 + (k + .5) * w / n, y, -d / 2 + .13, .034, w / n - .05, 0xc09a62, PI / 2, PI / 2);
  },
  // the same cake on the same table, and nobody has touched it
  cake(w, d, h, r, box, rod) {
    rod(0, h - .02, 0, .86, .035, 0xe4ded0); rod(0, h / 2, 0, .07, h - .04, tube); rod(0, .015, 0, .44, .03, tube);
    rod(0, h + .008, 0, .4, .014, 0xd9d4c6); rod(0, h + .06, 0, .3, .1, 0xe9dccb); rod(0, h + .115, 0, .306, .016, 0xd98c94);
    for (let q = 0; q < 6; q++) { const a = q * PI / 3; rod(.1 * Math.cos(a), h + .15, .1 * Math.sin(a), .01, .06, PAINTS[q % 4]); }
  },
  mess(w, d, h, r, box, rod) {
    const c = r.pick([0xcfc9b4, 0xb7c3bd, 0xd2b98a]);
    box(0, h - .016, 0, w - .06, .032, d * .56, c); box(0, h - .05, 0, w - .16, .04, .05, tube, METAL);
    for (const s of pair) { box(0, .3, s * (d / 2 - .1), w - .1, .03, .2, beech, WOOD); for (const t of pair) box(t * (w / 2 - .4), .15, s * (d / 2 - .1), .04, .29, .16, tube, METAL); }
    for (const t of pair) { box(t * (w / 2 - .4), h / 2 - .02, 0, .05, h - .06, .3, tube, METAL); box(t * (w / 2 - .4), .2, 0, .036, .036, d - .25, tube, METAL); }
    if (r() < .35) for (let k = r.int(1, 3); k > 0; k--) rod(r.range(-.42, .42) * w, h + .04, r.range(-.2, .2) * d, .065, .08, PAINTS[k]);
  },
};
