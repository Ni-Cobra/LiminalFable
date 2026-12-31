// What the crafted props are made of (crafted.js, docs/models.md): every material there is, by name, and the painter of its grain.
// Pure (no three.js, no DOM): a worker paints the layers (worker.js), crafted-view.js puts them on the GPU, crafted-material.js lights them.
//
// A layer is a tile of 512 x 512, 4 numbers a point: how the surface slopes along u and v (128: flat), its tone (128: as it is, 255: twice as bright)
// and how much rougher it is (128: as it is). u runs the way the material does: along the grain, the brush strokes, the warp.
export const S = 512, LAYERS = ['smooth', 'moulded', 'powder', 'brushed', 'zinc', 'timber', 'straight', 'ply', 'weave', 'terry', 'hide', 'foam', 'card', 'print', 'speckle', 'grime'];
const at = (name) => LAYERS.indexOf(name);

// layer; size: metres of the tile along u and across it; rough: 0 a mirror .. 1 chalk; metal: 0 or 1; bump: how much of the slope counts; tone: how much of the
// tone; warm: how much redder it goes where it is darker (wood, leather); worn: what comes out where edges are rubbed [r, g, b, how much of it is that and not a paler
// shade of the colour, rough]; fuzz: a soft rim (cloth); dust: how well dust shows on it; clear: it is seen through (how much of its colour stays); glow: it gives light;
// edge: how round an edge of it is if nobody says (m)
const EDGE = { moulded: .0025, powder: .0012, brushed: .001, zinc: .001, timber: .004, straight: .003, ply: .002, weave: .012, terry: .015, hide: .01, foam: .006, card: .001, print: 0 };
const F = (layer, size, rough, o = {}) => ({ layer: at(layer), size: Array.isArray(size) ? size : [size, size], rough, metal: 0, bump: 1, tone: 1, warm: 0, worn: [.8, .8, .8, .25, .5], fuzz: 0, dust: .5, clear: 0, glow: 0, edge: EDGE[layer] ?? .0015, ...o });
const STEEL = [.42, .41, .39, .9, .45], RAW = [.62, .46, .3, .75, .8];
export const FINISHES = {
  // plastics
  plastic: F('moulded', .16, .52, { bump: .5 }), gloss: F('smooth', .5, .2, { bump: .3 }), rubber: F('speckle', .12, .86, { bump: .6, worn: [.3, .3, .3, .5, .9], dust: 1 }),
  // metals: what is painted, and what is bare
  powder: F('powder', .1, .46, { worn: STEEL }), enamel: F('powder', .22, .24, { bump: .35, worn: STEEL }), brushed: F('brushed', .3, .36, { metal: 1, worn: [.8, .8, .8, .3, .3] }), chrome: F('smooth', .6, .07, { metal: 1, bump: .12, tone: .6, worn: [.45, .42, .38, .5, .5], dust: .6 }),
  steel: F('brushed', .5, .42, { metal: 1, bump: .5 }), zinc: F('zinc', .22, .42, { metal: 1, bump: .35 }), cast: F('speckle', .09, .62, { metal: 1, bump: 1.3 }), brass: F('brushed', .3, .26, { metal: 1, bump: .4 }),
  // wood, and what passes for it
  wood: F('timber', [1.3, .34], .52, { warm: .8, worn: RAW, bump: .8 }), varnish: F('timber', [1.3, .34], .24, { warm: .8, worn: RAW, bump: .35 }), veneer: F('straight', [1.1, .3], .36, { warm: .7, worn: RAW, bump: .5 }), laminate: F('straight', [1.1, .3], .3, { warm: .4, worn: [.55, .47, .36, .8, .8], bump: .15, tone: .7 }),
  ply: F('ply', [.4, .0128], .6, { warm: .7, worn: RAW }), melamine: F('moulded', .2, .34, { bump: .35, worn: [.55, .47, .36, .8, .8] }), board: F('speckle', .07, .9, { tone: 1.3, warm: .4 }),
  // soft things
  weave: F('weave', .052, .93, { fuzz: .5, worn: [.6, .6, .6, .1, 1], bump: 1.1, dust: .8 }), canvas: F('weave', .026, .9, { fuzz: .25, worn: [.6, .6, .6, .2, 1], dust: .8 }), terry: F('terry', .07, 1, { fuzz: .9, bump: 1.4, worn: [.6, .6, .6, .1, 1] }), felt: F('foam', .06, 1, { fuzz: .7, bump: .4, tone: .5 }),
  leather: F('hide', .16, .42, { warm: .3, worn: [.4, .3, .22, .7, .8] }), vinyl: F('hide', .11, .34, { bump: .6, worn: [.6, .57, .5, .6, .8] }), foam: F('foam', .045, .97, { bump: 1.3 }), net: F('weave', .02, .9, { fuzz: .2 }),
  // paper, board, and the rest
  card: F('card', .4, .9, { worn: [.68, .58, .45, .6, 1], dust: .3 }), paper: F('smooth', .3, .88, { bump: .5, dust: .2, edge: 0 }), print: F('print', 1, .6, { bump: 0, dust: .3 }), ceramic: F('smooth', .7, .1, { bump: .25, worn: [.8, .78, .72, .2, .4] }), stone: F('speckle', .2, .7), leaf: F('straight', [.3, .05], .5, { bump: .8, tone: .6, fuzz: .2 }),
  dark: F('smooth', .5, .8, { dust: .2, edge: 0 }), mirrorglass: F('smooth', .7, .05, { bump: .1, dust: 1, tone: .4 }),
  // seen through
  glass: F('smooth', .6, .05, { clear: .16, bump: .1 }), clearplastic: F('smooth', .4, .14, { clear: .42, bump: .5 }), veil: F('smooth', .4, .5, { clear: 1, bump: 0 }),
  // gives light
  glow: F('smooth', .4, .5, { glow: 1 }), opal: F('moulded', .2, .4, { glow: .55 }),
};
export const NAMES = Object.keys(FINISHES);
export const idOf = (name) => { const i = NAMES.indexOf(name); if (i < 0) throw new Error(`no finish is called ${name}: ${NAMES.join(', ')}`); return i; };
// What there is to `print` (kit.js), by place in the tile: none of it can be read
export const PRINTS = { form: 0, letter: 1, table: 2, notice: 3, plate: 4, barcode: 5, dial: 6, warning: 7, keys: 8, stamp: 9, map: 10, menu: 11, sticker: 12, handwriting: 13, scale: 14, gauge: 15 };

// ---------------------------------------------------------------- the painter
function rnd(x, y, s) { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
// noise that repeats with the tile: px, py: how many swells of it across
function tn(x, y, px, py, s) {
  const u = x / S * px, v = y / S * py, a = Math.floor(u), b = Math.floor(v); let f = u - a, g = v - b; f *= f * (3 - 2 * f); g *= g * (3 - 2 * g);
  const x0 = ((a % px) + px) % px, x1 = (x0 + 1) % px, y0 = ((b % py) + py) % py, y1 = (y0 + 1) % py, p = rnd(x0, y0, s), q = rnd(x1, y0, s), r = rnd(x0, y1, s), t = rnd(x1, y1, s);
  return p + (q - p) * f + (r - p) * g + (p - q - r + t) * f * g;
}
const fbm = (x, y, p, q, s) => .5 * tn(x, y, p, q, s) + .3 * tn(x, y, p * 2, q * 2, s + 1) + .2 * tn(x, y, p * 4, q * 4, s + 2);
const ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// the nearest of a scatter of points, n to a side: [how far it is, how far the next is, which]
function cells(x, y, n, s, jitter = .9) {
  const u = x / S * n, v = y / S * n, a = Math.floor(u), b = Math.floor(v); let d1 = 9, d2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const p = ((a + i) % n + n) % n, q = ((b + j) % n + n) % n, d = Math.hypot(a + i + .5 + (rnd(p, q, s) - .5) * jitter - u, b + j + .5 + (rnd(p, q, s + 1) - .5) * jitter - v); if (d < d1) { d2 = d1; d1 = d; id = p + q * n; } else if (d < d2) d2 = d; }
  return [d1, d2, id];
}
// fine lines: n of them, each `long` points, at any angle or all along u; out: how deep
function hairs(n, long, s, along = false, curl = 0) {
  const H = new Float32Array(S * S);
  for (let k = 0; k < n; k++) {
    let x = rnd(k, 1, s) * S, y = rnd(k, 2, s) * S, a = along ? (rnd(k, 3, s) - .5) * .05 : rnd(k, 3, s) * 6.283; const l = long * (.3 + rnd(k, 4, s)), d = .3 + .7 * rnd(k, 5, s), c = (rnd(k, 6, s) - .5) * curl;
    for (let t = 0; t < l; t++) { x += Math.cos(a); y += Math.sin(a); a += c; const f = Math.sin(Math.PI * t / l) * d, i = ((Math.floor(x) % S) + S) % S, j = ((Math.floor(y) % S) + S) % S; H[i + j * S] = Math.max(H[i + j * S], f); }
  }
  return H;
}

// each layer: (x, y) => [height, tone, rougher], tone and rougher about 1 and 0. `deep`: how much of a slope one unit of height is
const PAINT = {
  smooth() { const h = hairs(150, 130, 5), k = hairs(40, 60, 9); return { deep: .5, f: (x, y) => { const i = x + y * S, smear = fbm(x, y, 4, 4, 3), n = tn(x, y, 9, 9, 8); return [-.35 * h[i] - .5 * k[i] + .5 * n, 1 - .06 * h[i] - .07 * smear + .035, .16 * h[i] + .5 * ss(.45, .8, smear) * .35 + .05 * rnd(x, y, 4)]; } }; },
  moulded: () => ({ deep: 1, f: (x, y) => { const a = cells(x, y, 90, 21)[0]; return [.55 * a + .3 * tn(x, y, 160, 160, 23), 1 + .06 * (tn(x, y, 12, 12, 24) - .5) - .05 * (a - .4), .12 * (tn(x, y, 6, 6, 25) - .5)]; } }),
  powder: () => ({ deep: 1.5, f: (x, y) => [.8 * fbm(x, y, 34, 34, 31) + .3 * tn(x, y, 90, 90, 33), 1 + .05 * (tn(x, y, 60, 60, 34) - .5), .1 * (tn(x, y, 7, 7, 35) - .5)] }),
  brushed() { const h = hairs(900, 260, 41, true); return { deep: .8, f: (x, y) => { const i = x + y * S, a = tn(x, y, 3, 256, 42), b = tn(x, y, 6, 128, 43), c = tn(x, y, 2, 40, 44); return [.5 * a + .35 * b - .7 * h[i], .86 + .2 * a + .13 * b - .22 * h[i] + .06 * (c - .5), .2 * (a - .5) + .25 * h[i]]; } }; },
  zinc: () => ({ deep: .6, f: (x, y) => { const [d, e, id] = cells(x, y, 11, 51), a = rnd(id, 1, 52) * 6.28, t = Math.sin((x * Math.cos(a) + y * Math.sin(a)) * .5), q = rnd(id, 3, 52); return [.2 * t * (.3 + q) + .15 * tn(x, y, 70, 70, 53), .8 + .34 * q + .05 * t - .07 * ss(.09, 0, e - d), .3 * (rnd(id, 5, 52) - .5)]; } }),
  // boards cut flat out of a trunk: arches down the middle, straight at the edges, pores all along
  timber() {
    const p = hairs(1700, 26, 61, true);
    return { deep: .8, f: (x, y) => {
      const u = x / S, b = Math.floor(y / S * 2), v = y / S * 2 - b - .5 + .1 * (rnd(b, 0, 66) - .5), sl = .55 * Math.sin(6.2832 * (u + rnd(b, 1, 66))) + .22 * Math.sin(12.566 * u + 2 + b) + .9;
      const wob = .1 * (fbm(x, y, 4, 14, 62) - .5) + .03 * (tn(x, y, 12, 50, 63) - .5), r = Math.sqrt(v * v * 6 + (.32 * sl) ** 2) + wob * .55, k = r * 15, ring = k - Math.floor(k), id = Math.floor(k);
      const late = ss(.35, .93, ring) * (1 - ss(.94, 1, ring)), fine = tn(x, y, 7, 256, 64), pore = p[x + y * S] * (.35 + .65 * (1 - late)), q = .5 + .5 * rnd(id, b, 65);
      return [-.5 * pore + .2 * late + .15 * fine, 1.2 - .56 * late * q - .42 * pore + .2 * (fine - .5) + .22 * (tn(x, y, 3, 6, 67) - .5) - .07 * b, .16 * pore - .1 * late];
    } };
  },
  // quarter-sawn, or printed to look it
  straight() { const p = hairs(1500, 40, 71, true); return { deep: .6, f: (x, y) => { const y2 = y + 10 * (tn(x, y, 3, 4, 72) - .5) + 3 * (tn(x, y, 8, 10, 73) - .5), a = tn(x, y2, 2, 92, 74), b = tn(x, y2, 4, 230, 75), c = tn(x, y2, 1, 26, 76), i = p[x + y * S]; return [-.5 * i + .3 * a, .98 + .5 * (a - .5) + .26 * (b - .5) + .42 * (c - .5) - .3 * i, .15 * i]; } }; },
  ply: () => ({ deep: 1, f: (x, y) => { const k = y / S * 9, id = Math.floor(k), f = k - id, odd = id & 1, line = ss(.1, 0, f) + ss(.9, 1, f), g = odd ? rnd(x, y >> 1, 81) : tn(x, y, 14, 200, 82); return [-.4 * line + .2 * g, (odd ? .8 : 1.12) * (.88 + .2 * g) - .4 * line, .1 * odd]; } }),
  // a plain weave of thick yarn: one thread over, one under, each of a slightly different dye
  weave: () => ({ deep: 1.6, f: (x, y) => { const n = 20, u = x / S * n, v = y / S * n, a = Math.floor(u), b = Math.floor(v), over = (a + b) & 1, p = u - a - .5, q = v - b - .5, t = over ? q : p, l = over ? p : q, id = over ? rnd(b % n, 3, 91) : rnd(a % n, 7, 92), hump = Math.sqrt(Math.max(0, 1 - 4 * t * t)) * (.55 + .45 * Math.cos(l * 3.0)), twist = Math.sin((over ? x + 2 * y : y + 2 * x) * .5), fibre = rnd(x, y, 93); return [hump + .08 * twist, .42 + .5 * hump + .28 * (id - .5) + .16 * (fibre - .5) + .05 * twist, 0]; } }),
  terry: () => ({ deep: 1.6, f: (x, y) => { const [d, , id] = cells(x, y, 40, 101, 1), q = rnd(id, 1, 102); return [1 - d * 1.2 + .25 * rnd(x, y, 103), .52 + .55 * Math.max(0, 1 - d * 1.15) + .2 * (q - .5), 0]; } }),
  hide: () => ({ deep: 1.7, f: (x, y) => { const a = x + 9 * tn(x, y, 13, 13, 111), b = y + 9 * tn(x, y, 13, 13, 112), [d, e] = cells(a, b, 44, 113), crease = ss(.16, 0, e - d), big = ss(.06, 0, Math.abs(fbm(x, y, 5, 5, 114) - .5)); return [.6 * (1 - d) - .7 * crease - .4 * big, 1.05 - .3 * crease - .13 * big + .05 * (tn(x, y, 8, 8, 115) - .5), .25 * crease]; } }),
  foam: () => ({ deep: 1.5, f: (x, y) => { const [d, , id] = cells(x, y, 46, 121, 1), r = .25 + .35 * rnd(id, 1, 122), pit = ss(r, r * .4, d); return [-pit, 1.05 - .4 * pit + .08 * (rnd(x, y, 123) - .5), 0]; } }),
  card() { const h = hairs(900, 18, 131, false, .2); return { deep: .5, f: (x, y) => { const f = .5 + .5 * Math.sin(y / S * 6.2832 * 66), i = h[x + y * S]; return [.25 * f + .12 * rnd(x, y, 132), .96 + .05 * f + .1 * (fbm(x, y, 9, 9, 133) - .5) + (i > .5 ? (rnd(x >> 3, y >> 3, 134) < .5 ? .09 : -.13) * i : 0), 0]; } }; },
  speckle: () => ({ deep: 1.2, f: (x, y) => { const a = rnd(x, y, 141), b = rnd(x >> 1, y >> 1, 142), n = fbm(x, y, 40, 40, 143); return [.5 * n + .25 * b, 1 + .2 * (b - .5) + .1 * (a - .5) + .2 * (n - .5) + (b > .97 ? .3 : 0), 0]; } }),
  // Over everything: x: scratches, y: where hands and rags have been, tone: how dirt and dust lie, last: what is rubbed first. (Not slopes)
  grime() { const h = hairs(190, 90, 151, false, .02), k = hairs(60, 26, 152, false, .1); return { raw: true, f: (x, y) => { const i = x + y * S, a = fbm(x, y, 3, 3, 153), b = fbm(x, y, 11, 11, 154); return [Math.max(h[i] * .8, k[i]), ss(.35, .75, .6 * a + .4 * b), .5 * b + .3 * a + .2 * tn(x, y, 64, 64, 155), .55 * tn(x, y, 40, 40, 156) + .45 * tn(x, y, 120, 120, 157)]; } }; },
  print: () => ({ raw: true, f: printed }),
};

// Sixteen things that were printed: words are only as long as words are, in rows as rows are. (white .. black in `tone`)
function printed(X, Y) {
  const k = (X >> 7) + (Y >> 7) * 4, x = (X & 127) / 128, y = (Y & 127) / 128, r = (a, b) => rnd(a, b, 160 + k);
  const box = (a, b, c, d) => x > a && x < c && y > b && y < d, edge = (a, b, c, d, w) => box(a, b, c, d) && !box(a + w, b + w, c - w, d - w);
  // a row of words: lines `h` apart, letters a grey that is broken up a little
  const words = (a, b, c, d, h, fill = .8) => { if (!box(a, b, c, d)) return 0; const row = Math.floor((y - b) / h), f = (y - b) / h - row; if (f < .3 || f > .74) return 0; const end = a + (c - a) * (rnd(row, 9, 171 + k) < .25 ? .5 : .82 + .18 * rnd(row, 8, 171 + k)); if (x > end) return 0; const w = Math.floor(x * 24 + rnd(row, 3, 172) * 9), gap = rnd(w, row, 173 + k) > fill, l = rnd(Math.floor(x * 128), row, 174); return gap ? 0 : .45 + .5 * l; };
  let ink = 0;
  switch (k) {
    case 0: ink = Math.max(words(.08, .05, .6, .12, .05), words(.08, .2, .9, .95, .075), edge(.06, .17, .94, .97, .012) ? .8 : 0, box(.06, .17, .94, .97) && (y - .17) % .15 < .01 ? .6 : 0, box(.55, .17, .56, .97) ? .6 : 0); break;
    case 1: ink = Math.max(words(.1, .06, .45, .15, .04), words(.1, .24, .92, .8, .045), words(.6, .86, .85, .92, .06)); break;
    case 2: ink = Math.max(edge(.05, .05, .95, .95, .01) ? .8 : 0, box(.05, .05, .95, .95) && ((y - .05) % .075 < .009 || (x - .05) % .18 < .008) ? .55 : 0, box(.05, .05, .95, .125) ? .35 : 0, words(.07, .125, .95, .95, .075, .5)); break;
    case 3: ink = Math.max(box(.0, .0, 1, .2) ? .85 : 0, words(.1, .3, .92, .5, .1), words(.1, .56, .92, .95, .06)); break;
    case 4: ink = Math.max(edge(.02, .02, .98, .98, .014) ? .9 : 0, words(.08, .1, .92, .9, .13, .7), box(.6, .55, .9, .85) ? .3 : 0); break;
    case 5: ink = box(.1, .1, .9, .7) ? (rnd(Math.floor(x * 62), 0, 181) > .48 ? 1 : 0) : words(.2, .75, .8, .9, .13); break;
    case 6: { const a = Math.atan2(x - .5, .5 - y), q = Math.hypot(x - .5, y - .5); ink = q > .4 && q < .46 && Math.abs(a) < 2.4 && Math.abs((a * 8) % 1) < .22 ? 1 : q < .5 && q > .488 ? .5 : 0; break; }
    case 7: ink = Math.max(box(.03, .03, .97, .97) && Math.floor((x + y) * 9) % 2 ? (y < .2 || y > .8 ? .95 : 0) : 0, words(.1, .32, .9, .7, .09)); break;
    case 8: { const u = x * 4 % 1, v = y * 4 % 1; ink = u > .12 && u < .88 && v > .12 && v < .88 ? (Math.hypot(u - .5, v - .5) < .14 && r(Math.floor(X / 5), Math.floor(Y / 5)) > .4 ? .9 : .06) : .3; break; }
    case 9: { const q = Math.hypot(x - .5, y - .5); ink = (q > .4 && q < .44) || (q > .3 && q < .315) ? .7 * r(X >> 2, Y >> 2) + .2 : words(.28, .4, .72, .6, .1) * .8; break; }
    case 10: { const w = Math.abs(fbm(X, Y, 8, 8, 185) - .5); ink = w < .02 ? .7 : fbm(X, Y, 12, 12, 187) > .62 ? .25 : box(.62, .72, .96, .96) ? words(.65, .75, .93, .94, .05) : 0; break; }
    case 11: ink = Math.max(box(.2, .06, .8, .16) ? words(.2, .06, .8, .16, .1) : 0, words(.08, .26, .62, .95, .08), words(.8, .26, .93, .95, .08)); break;
    case 12: ink = Math.max(box(0, 0, 1, .34) ? .75 : 0, words(.08, .42, .9, .9, .16), box(.08, .1, .3, .24) ? -.6 : 0); break;
    case 13: { const row = Math.floor(y * 7), f = y * 7 - row; ink = row > 0 && row < 6 && x > .1 && x < .55 + .35 * r(row, 1) && Math.abs(f - .5 - .22 * Math.sin(x * 70 + row * 3 + 2 * Math.sin(x * 23)) * r(Math.floor(x * 14), row)) < .075 && r(Math.floor(x * 9), row + 9) > .16 ? .8 : 0; break; }
    case 14: ink = x > .1 && x < (Math.floor(y * 32) % 4 ? .35 : .6) && y * 32 % 1 < .3 ? .9 : Math.floor(y * 32) % 4 === 0 && x > .68 && x < .9 && y * 32 % 1 < .7 ? .5 * r(X >> 1, Y >> 1) + .2 : 0; break;
    default: { const a = Math.atan2(x - .5, .62 - y), q = Math.hypot(x - .5, y - .62); ink = q > .36 && q < .46 && Math.abs(a) < 1.1 ? (Math.abs((a * 7) % 1) < .2 ? .9 : a > .6 ? .45 : 0) : q < .34 && Math.abs(a - .5) < .035 ? 1 : 0; }
  }
  return [.5, .5, .5 * (1 - .9 * Math.max(0, ink)) * (1 + .03 * (rnd(X, Y, 190) - .5)), .5];
}

// One layer, 512 x 512 x 4
export function paintFinish(layer) {
  const { deep = 1, raw = false, f } = PAINT[LAYERS[layer]](), out = new Uint8Array(S * S * 4), H = raw ? null : new Float32Array(S * S), q = (v) => Math.max(0, Math.min(255, Math.round(v)));
  for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) {
    const p = f(x, y);
    if (raw) { for (let k = 0; k < 4; k++) out[i * 4 + k] = q(255 * p[k]); continue; }
    H[i] = p[0]; out[i * 4 + 2] = q(128 * p[1]); out[i * 4 + 3] = q(128 + 255 * p[2]);
  }
  if (!raw) { let m = 0; for (let i = 0; i < S * S; i++) m += out[i * 4 + 2]; m = 128 / (m / S / S); for (let i = 0; i < S * S; i++) out[i * 4 + 2] = q(out[i * 4 + 2] * m); }   // (on the whole a thing has the colour it was given)
  if (!raw) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = x + y * S, u = H[(x + 1) % S + y * S] - H[(x + S - 1) % S + y * S], v = H[x + (y + 1) % S * S] - H[x + (y + S - 1) % S * S];
    out[i * 4] = q(128 + 127 * u * deep); out[i * 4 + 1] = q(128 + 127 * v * deep);
  }
  return out;
}
