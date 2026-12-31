// Crafted props (docs/models.md): the rails of the clothes shops and what hangs on them.

const PI = Math.PI, pair = [-1, 1];
const COATS = [0x3b3d46, 0x6c5442, 0x2f3b54, 0x743436, 0x8b8373, 0x45533f, 0xb5aa92, 0x303034, 0x5a5f66];
const SHIRTS = [0xd6d2c6, 0x8399b0, 0xb18e8c, 0x939e84, 0xcabd98, 0x57677e, 0xd0c8b8, 0x7d6a80];

// One garment on its hanger: shoulders along z, as thick along x as it hangs. The rail runs along x at height `top`.
// What it is: 0 a coat, 1 a jacket, 2 a shirt, 3 nothing but the hanger, 4 a dress, 5 trousers folded over the bar. All its numbers come from one `r`,
// drawn before anything is made, so that it is the same at every level of detail.
const CUT = {
  //      across the shoulders, waist and hem (as a part of the shoulders); how thick; how far its folds stand out
  0: { chest: .88, waist: .84, hem: 1.0, thick: .032, fold: .009 },
  1: { chest: .84, waist: .78, hem: .86, thick: .026, fold: .007 },
  2: { chest: .8, waist: .76, hem: .84, thick: .014, fold: .008 },
  4: { chest: .8, waist: .64, hem: 1.3, thick: .011, fold: .018 },
  5: { chest: .74, waist: .72, hem: .66, thick: .017, fold: .005 },
};
const powed = (v, e) => Math.sign(v) * Math.abs(v) ** e;
function garment(k, x, top, g) {
  const { kind, c, turn, q, sw, len, sleeve, flip } = g, cloth = k.of(kind === 0 ? 'felt' : kind === 1 && q < .3 ? 'leather' : kind === 1 || kind === 5 ? 'canvas' : 'weave', c, { grime: .45, wear: .6 });
  const y0 = top - .066, phase = q * 17, cut = CUT[kind];
  k.at([x, 0, 0], [turn], () => {
    if (k.lod > 2) { if (kind !== 3) k.box(cloth, [0, y0 - len / 2, 0], [.045, len, sw * 1.7], { r: 0 }); return; }
    if (k.lod < 2) {   // the hanger: a bar of wood across the shoulders and a hook of wire over the rail
      const wood = k.of('varnish', 0x9a7248, { grime: .5 }), wire = k.of('chrome', 0xaeb0b0);
      k.tube(wood, [[0, y0 - .048, -sw + .016], [0, y0 + .004, 0, .05], [0, y0 - .048, sw - .016]], .017);
      k.tube(wire, [[0, y0 + .006, 0], [0, top - .006, 0], [0, top + .019, -.004], [0, top + .016, -.022], [0, top + .002, -.024]], .004);
      if (kind === 5) k.tube(wood, [[0, y0 - .048, -sw + .024], [0, y0 - .048, sw - .024]], .014);
    }
    if (kind === 3) return;
    const trousers = kind === 5, W = trousers ? sw : sw;
    // how far down a row is (0 at the neck, 1 at the hem), from the hem up; the first closes it underneath
    const rows = [[1, 1], [1], [.985], [.74], [.48], [.24], [.09], [.025], [0]], few = [[1, 1], [1], [.6], [.22], [.03], [0]], R = k.lod ? few : rows, n = [18, 12, 8][k.lod], m = R.length - 1;
    const wide = (v) => (v < .09 ? 1 - (1 - cut.chest) * (v / .09) * .7 : v < .48 ? cut.chest + (cut.waist - cut.chest) * ((v - .09) / .39) : cut.waist + (cut.hem - cut.waist) * ((v - .48) / .52)) * W;
    const fat = (v) => cut.thick * (v < .001 ? .14 : v < .03 ? .55 : v < .1 ? .85 : v > .97 ? .72 : 1 - .16 * v);
    const body = (i, j) => {
      const [v, under] = R[j], a = i / n * 2 * PI, cs = Math.cos(a), sn = Math.sin(a), half = wide(v), z = powed(cs, .72) * half, u = z / half;
      // the folds: two or three soft ones, that open towards the hem
      const swell = 1 + .32 * v * Math.sin(u * 5.3 + phase), t = fat(v) * swell, wave = cut.fold * v ** 1.4 * Math.sin(u * 6.9 + phase * 1.7);
      // the top follows the hanger; the hem is cut straight
      const drop = v * len, slope = trousers ? .006 * Math.abs(u) : .058 * Math.min(1, Math.abs(z) / sw) ** 1.3 + (Math.abs(u) > .86 ? .012 * (Math.abs(u) - .86) / .14 : 0);
      const y = y0 + (trousers ? -.028 : .019) - drop - slope * Math.max(0, 1 - drop / .17) + (under ? .014 : 0);
      return [under ? wave : powed(sn, .8) * t + wave, y, under ? z * .93 : z];
    };
    k.grid(cloth, n, m, body, { wrap: true });
    if (k.lod > 1) return;
    if (!trousers && sleeve) {
      // sleeves: out over the end of the hanger and then straight down, flat, a little narrower at the wrist, cut straight across
      const long = sleeve === 1 ? (kind === 0 ? .6 : .56) : .2, ax = kind === 0 ? .022 : kind === 1 ? .018 : .011, az = kind === 0 ? .043 : kind === 1 ? .037 : .03;
      const S = k.lod ? [[1, 1], [1], [.5], [.1], [0]] : [[1, 1], [1], [.68], [.42], [.2], [.07], [0]], q2 = k.lod ? 6 : 9;
      for (const s of pair) {
        const lean = .012 * Math.sin(phase + s * 2.2), ring = (j, out, grow = 1) => (i) => {
          const [v, under] = S[j], a = i / q2 * 2 * PI, e = v < .001 ? .15 : v < .1 ? .8 : 1 - (sleeve === 1 ? .28 : .1) * v;
          const zc = s * (sw - .038 + .05 * Math.min(1, v * 4) ** .7 + .008 * Math.sin(PI * v) + lean * v), yc = y0 - .042 - long * v - (v < .001 ? -.006 : 0);
          return under ? [lean * v, yc + .012, zc] : [Math.sin(a) * ax * e * grow + flip * cut.thick * .35 * Math.min(1, v * 5) + lean * v + .004 * v * Math.sin(phase + v * 9), yc, zc + Math.cos(a) * az * e * grow];
        };
        k.grid(cloth, q2, S.length - 1, (i, j) => ring(j)(i), { wrap: true });
      }
    }
    k.near(0, () => {
      if (trousers) { for (const s of pair) k.tube(k.of('canvas', 0x1f1d1c), [[s * (cut.thick + .0006), y0 - .05, flip * .03], [s * (cut.thick * .8 + .0006), y0 - len + .03, flip * .022]], .0026); return; }
      // a collar turned down, and buttons down the edge one sees
      if (kind !== 4) for (const s of pair) k.box(cloth, [s * (cut.thick * .5 + .004), y0 - .014 - (kind === 2 ? .004 : .016), s * .016], [.008, kind === 2 ? .036 : .07, kind === 2 ? .07 : .06], { r: .003, turn: [0, 0, s * .42] });
      else k.box(k.of('leather', 0x3a2a24), [0, y0 - .014 - len * .34, 0], [cut.thick * 2.5, .026, sw * 1.42], { r: .006, corner: .008 });
      if (kind < 2) for (let i = 0; i < 3; i++) k.box(k.of('plastic', 0x2a2628), [fat(.3) + .002, y0 - .2 - i * .12, flip * sw * .12], [.006, .015, .015], { r: 0 });
    });
    if (g.tag) k.near(1, () => { k.tube(k.of('plastic', 0xd8d4c6), [[0, y0 - .06, sw + .004], [.004, y0 - .2, sw + .034]], .0022); k.box(k.of('card', 0xd9d0b8, { wear: 0 }), [.004, y0 - .232, sw + .036], [.003, .062, .04], { r: .001, turn: [0, .08 * flip] }); });
  });
}
const LONG = { 0: [.88, 1.04], 1: [.62, .76], 2: [.66, .8], 4: [.84, 1.06], 5: [.5, .6], 3: [.5, .6] };
// what hangs along a rail `room` long (or round a ring: room = 2 pi): a thing, then a little space, now and then a wide one
function hang(r, n, room, mix, ring = false) {
  const out = [], step = room / n;
  let at = ring ? 0 : -room / 2 + step * r.range(.2, .9);
  for (let i = 0; i < n; i++) {
    let p = r() * mix.reduce((s, m) => s + m[1], 0), kind = mix[0][0];
    for (const [w, share] of mix) { if ((p -= share) <= 0) { kind = w; break; } }
    const c = r.pick(kind === 2 || kind === 4 ? SHIRTS : COATS), q = r(), turn = r.range(-.2, .2), tag = r() < .18, len = r.range(...LONG[kind]), sw = r.range(.16, .178), sl = r(), flip = r() < .5 ? 1 : -1, gap = r(), jitter = r.range(.85, 1.15);
    if (ring || at <= room / 2) out.push({ x: at, kind, c, q, turn, tag, len, sw, flip, sleeve: kind === 2 ? (sl < .45 ? 2 : 1) : kind === 4 ? (sl < .6 ? 0 : 2) : 1 });
    at += step * jitter * (gap < .13 ? 2.6 : gap < .3 ? 1.35 : .82);
  }
  return out;
}
const WARM = [[0, 36], [1, 40], [5, 16], [3, 8]], LIGHT = [[2, 52], [4, 34], [5, 6], [3, 8]];

const straight = (k, { w, d, h }, variant, r) => {
  const chrome = k.of('chrome', 0xb6b8ba, { wear: 1.3, grime: .7 }), black = k.of('rubber', 0x2e2f31), grey = k.of('plastic', 0x77797a);
  const L = w - .1, top = h - .03, foot = d - .08;
  for (const s of pair) {
    const x = s * L / 2;
    k.tube(chrome, [[x, .085, -foot / 2], [x, .085, foot / 2]], .032);
    k.tube(chrome, [[x, .08, 0], [x, h * .62, 0]], .036); k.tube(chrome, [[x, h * .6, 0], [x, top + .012, 0]], .027);
    k.drum(grey, [x, h * .6 - .022, 0], .045, .05, { r: .008 });
    k.lathe(black, [[0, 0], [.016, 0, .003], [.016, .022, .003], [0, .022]], { at: [x + s * .019, h * .6 + .003, 0], turn: [0, 0, s * -PI / 2] });
    for (const t of pair) { k.castor({ tyre: black, hub: grey, fork: chrome, stem: chrome }, [x, .075, t * (foot / 2 - .012)], .048, { twin: false, yaw: r.range(-1, 1) }); k.drum(black, [x, .085, t * foot / 2], .036, .008, { turn: [0, t * PI / 2] }); }
  }
  k.tube(chrome, [[-L / 2 - .02, top, 0], [L / 2 + .02, top, 0]], .026);
  for (const s of pair) k.lathe(grey, [[0, 0], [.021, .002, .008], [.019, .026, .008], [0, .028]], { at: [s * (L / 2 + .019), top, 0], turn: [0, 0, s * -PI / 2] });
  k.tube(chrome, [[-L / 2, .11, 0], [L / 2, .11, 0]], .022);
  const room = L - .14, list = hang(r, Math.floor(room / (variant ? .13 : .12)), room, variant ? LIGHT : WARM);
  for (const g of list) garment(k, g.x, top, { ...g, len: Math.min(g.len, top - .24) });
};
const round = (k, { w, h }, r) => {
  const chrome = k.of('chrome', 0xb6b8ba, { wear: 1.3, grime: .7 }), black = k.of('rubber', 0x2e2f31), grey = k.of('plastic', 0x77797a), R = Math.min(.25, w * .27), top = h - .03;
  k.ring(4, () => { k.tube(chrome, [[0, .11, 0], [0, .08, .3]], .028); k.castor({ tyre: black, hub: grey, fork: chrome, stem: chrome }, [0, .07, .3], .045, { twin: false, yaw: r.range(-1, 1) }); k.tube(chrome, [[0, top, 0], [0, top, R]], .016); }, PI / 4);
  k.tube(chrome, [[0, .09, 0], [0, top, 0]], .04); k.drum(grey, [0, h * .6, 0], .056, .05, { r: .01 });
  k.tube(chrome, Array.from({ length: 24 }, (_, i) => [R * Math.sin(i / 12 * PI), top, R * Math.cos(i / 12 * PI)]), .024, { closed: true });
  k.lathe(grey, [[.02, top - .01], [.04, top + .012, .012], [.03, top + .036, .012], [0, top + .04]]);
  const list = hang(r, 13, 2 * PI, r() < .5 ? LIGHT : WARM, true);
  // (turned about the middle, the shoulders out from it)
  for (const g of list) if (g.x < 2 * PI - .25) k.at([Math.sin(g.x) * R, 0, Math.cos(g.x) * R], [g.x], () => garment(k, 0, top, { ...g, turn: g.turn * .5, sw: g.sw * .95, len: Math.min(g.len, top - .24) }));
};

export const CLOTHES = {
  // 0: coats and jackets close together, 1: shirts with room between them. As wide as it is deep, it is a ring of them (2)
  rack: {
    size: (w, d, h) => [w, h + .025, d], sized: true, shapes: 3,
    split(r, { w, d, h }) { return [[0, 0, r.range(-.04, .04), Math.abs(w - d) < .1 ? 2 : r.int(0, 1), w, d, h]]; },
    make(k, { shape, w, d, h, r }) { if (Math.abs(w - d) < .1) round(k, { w, h }, r); else straight(k, { w, d, h }, shape % 2, r); },
  },
};
