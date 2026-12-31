// Parts that the machines of the weight room are all made of (craft-weights.js): square and oval tube with its plates and bolts, feet and end
// caps, upholstered pads on their boards, the stack of weights with its guide rods and pin, pulleys, cable, knurled bars and the plates that go on
// them. About 1985 to 1997: welded steel, powder coated, vinyl over plywood.
import { poly } from './kit.js';

export const PI = Math.PI, pair = [-1, 1];
export const FRAMES = [0x2e3033, 0xd5d3c9, 0x74332d, 0x6e7378], HIDES = [0x25262a, 0x6c2b27, 0x27354f, 0x2d4434], IRON = 0x2b2c2f;

// the finishes a machine is made of. `frame` is what it is painted (colour 1 of `dress`), `hide` what its pads are covered in (colour 2)
export function finishes(k) {
  return {
    frame: k.of('powder', 0xffffff, { tint: 1, wear: 1.4, grime: .55 }), hide: k.of('vinyl', 0xffffff, { tint: 2, wear: 1.3, grime: .6 }), piping: k.of('vinyl', 0xffffff, { tint: 2, wear: 1.7, grime: .5 }),
    black: k.of('plastic', 0x313235, { grime: .7 }), rubber: k.of('rubber', 0x333437, { grime: .8 }), grip: k.of('rubber', 0x37383b, { wear: 1.3, grime: .6 }),
    chrome: k.of('chrome', 0xbcbebd, { grime: .5 }), steel: k.of('steel', 0x96999a, { grime: .6 }), knurl: k.of('steel', 0x74777a, { wear: 1.6, gloss: -.4 }),
    iron: k.of('powder', IRON, { wear: 1.7, grime: .7 }), bolt: k.of('steel', 0x8c8f90, { wear: 1.2 }), cable: k.of('rubber', 0x222326), label: k.of('paper', 0xd9d6c8, { grime: .5 }),
    board: k.of('powder', 0x26272a), dark: k.of('dark', 0x151515),
  };
}

// a length of square or oval tube through points [x, y, z, r], w across and h the other way. up: which way h points (else: z for what stands, y for what lies)
export function tube(k, f, points, w, h = w, { up = null, bend = .04, oval = false, ends = true } = {}) {
  const [a, b] = points, long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), stands = Math.abs(b[1] - a[1]) > .9 * long;
  if (k.lod > 2 && points.length === 2 && long < .3) return;
  // (two that cross must not have their faces in one plane: what runs across is a hair thinner, what runs front to back a hair less so)
  const d = Math.abs(b[0] - a[0]) > .9 * long ? .0017 : Math.abs(b[2] - a[2]) > .9 * long ? .0009 : 0; w -= d; h -= d;
  k.tube(f, points, w, { section: [w, h, oval ? Math.min(w, h) * .49 : Math.min(w, h) * .09], up: up || (stands ? [0, 0, 1] : [0, 1, 0]), bend, ends: ends && k.lod < 2 });
}
// Something turned, with no more edges round it than it needs: every stretch of the profile [radius, height] by itself, so that its corners stay
// sharp. n: how many edges round at each level of detail. The axis is y of where it stands
export function turned(k, f, profile, at, turn, n) {
  const N = n[Math.min(k.lod, n.length - 1)];
  k.at(at, turn, () => { for (let i = 0; i + 1 < profile.length; i++) k.grid(f, N, 1, (u, v) => { const [q, y] = profile[i + v], a = u / N * 2 * PI; return [Math.sin(a) * q, y, Math.cos(a) * q]; }, { wrap: true }); });
}
// a rubber pad under the end of a tube, or a moulded plug in one
export function foot(k, P, x, z, w, d, y = 0, h = .014) { k.near(2, () => k.box(P.rubber, [x, y + h / 2, z], [w, h, d], { r: 0 })); }
export function cap(k, P, at, size, turn = [0]) { k.near(1, () => k.box(P.black, at, size, { r: .0025, turn })); }
// a bolt head on its washer, its axis along +z turned by `turn`
export function bolt(k, P, at, turn = [0], d = .019) {
  k.near(0, () => k.at(at, turn, () => {
    k.extrude(P.bolt, circle6(d * .8, .002), d * .5, { r: 0 });
    k.extrude(P.bolt, circle6(d * .52, d * .44), d * .3, { r: 0, open: 'back' });
  }));
}
// (six corners, sharp)
const circle6 = (R, off) => Array.from({ length: 6 }, (_, i) => { const a = i / 6 * 2 * PI, b = a + PI / 6, x = R * Math.cos(a), y = R * Math.sin(a); return [x, y, Math.cos(b), Math.sin(b), Math.cos(b), Math.sin(b), 0]; }).flatMap((p, i, all) => [p, [all[(i + 1) % 6][0], all[(i + 1) % 6][1], p[2], p[3], p[4], p[5], 0]]);
// a welded and bolted corner plate: its right angle at the origin, legs `a` along x and `b` along y, facing +z
export function gusset(k, P, at, turn, a = .11, b = .11, t = .006) {
  k.near(1, () => k.at(at, turn, () => {
    k.extrude(P.frame, poly(k, [[0, 0], [a, 0], [a, b * .24], [a * .24, b], [0, b]]), t, { r: 0 });
    bolt(k, P, [a * .66, b * .17, t / 2], [0], .014); bolt(k, P, [a * .17, b * .66, t / 2], [0], .014);
  }));
}
// an upholstered pad [w, h, d] with its middle at `at`: vinyl drawn over foam, crowned, with a welt round it, on a board of plywood
export function pad(k, P, at, [w, h, d], turn = [0], { corner = .045, crown = .008 } = {}) {
  k.at(at, turn, () => {
    k.near(1, () => k.box(P.board, [0, -h / 2 - .004, 0], [w - .02, .012, d - .02], { r: 0, corner: .02 }));
    if (k.lod > 1) { k.box(P.hide, [0, 0, 0], [w, h, d], { r: .012, corner: k.lod > 2 ? 0 : .03 }); return; }
    const row = (y, inset) => ({ y, w: w - 2 * inset, d: d - 2 * inset, corner: Math.max(.006, corner - inset) });
    k.loft(P.hide, [row(-h / 2, .006), row(-h / 2 + .012, 0), row(h / 2 - .022, -.002), row(h / 2 - .006, .006), row(h / 2, .022), row(h / 2 + crown, Math.min(w, d) * .36)], { smooth: false });
    k.near(0, () => k.tube(P.piping, [[-w / 2 + .006, h / 2 - .008, -d / 2 + .006, corner], [w / 2 - .006, h / 2 - .008, -d / 2 + .006, corner], [w / 2 - .006, h / 2 - .008, d / 2 - .006, corner], [-w / 2 + .006, h / 2 - .008, d / 2 - .006, corner]], .006, { closed: true }));
  });
}
// a roller: foam in vinyl on a spindle, its axis along x
export function roller(k, P, at, length, d = .12) {
  const R = d / 2, L = length / 2;
  turned(k, P.hide, [[.012, -L], [R - .012, -L], [R, -L + .014], [R, L - .014], [R - .012, L], [.012, L]], at, [0, 0, -PI / 2], [16, 12, 8, 6]);
  k.near(0, () => { for (const s of pair) turned(k, P.black, [[R * .42, 0], [R * .36, .012], [0, .012]], [at[0] + s * L, at[1], at[2]], [0, 0, -s * PI / 2], [12]); });
}
// a rubber grip from one point to the other, with its end stop
export function grip(k, P, a, b, d = .038) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...u) || 1, e = (q) => [0, 1, 2].map((i) => a[i] + u[i] * q);
  if (k.lod > 2) return;
  k.tube(P.grip, [a, b], d, { ends: k.lod < 2 });
  k.near(0, () => { for (let i = 1, n = Math.max(1, Math.floor(l / .032)); i < n; i++) k.tube(P.rubber, [e(i / n - .009 / l), e(i / n + .009 / l)], d + .0036, { ends: false }); k.tube(P.black, [e(1 - .02 / l), e(1 + .004 / l)], d + .008, {}); });
}
// a disc weight, its axis along x, its middle at `at`: a raised rim, a thin web, a boss round the hole. colour: what it is painted (else black).
// faces: which of its two faces are seen, [towards -x, towards +x]: the other lies against a plate and is left flat
export function disc(k, P, at, D, t, colour = null, faces = [true, true]) {
  const f = colour === null ? P.iron : k.of('powder', colour, { wear: 1.8, grime: .6 }), R = D / 2, hole = .0262, rim = Math.min(.034, R * .18), boss = Math.min(.062, R * .5), T = t / 2, W = t * .15;
  const face = (seen, s) => (seen && k.lod < 2 ? (k.lod ? [[hole, s * W], [R - rim - .006, s * W], [R - rim, s * T]] : [[hole, s * T], [boss, s * T], [boss + .01, s * W], [R - rim - .008, s * W], [R - rim, s * T]]) : [[k.lod > 2 ? 0 : hole, s * T]]);
  const edge = k.lod ? [[R, -T], [R, T]] : [[R - .005, -T], [R, -T + .006], [R, T - .006], [R - .005, T]];
  turned(k, f, [...face(faces[0], -1), ...edge, ...face(faces[1], 1).reverse()], at, [0, 0, -PI / 2], [D > .3 ? 26 : 20, 14, 10, 8]);
  // (the collar of bare steel round the hole, and what was cast on it: never to be read)
  k.near(0, () => { for (const s of pair) if (faces[s > 0 ? 1 : 0]) { turned(k, P.steel, [[hole + .014, 0], [hole + .012, .0028], [hole, .0028]], [at[0] + s * T, at[1], at[2]], [0, 0, -s * PI / 2], [12]); if (D > .3) for (const [a, l] of [[.5, .06], [2.6, .04], [4.4, .05]]) k.at(at, [s * PI / 2], () => k.box(f, [Math.cos(a) * R * .57, Math.sin(a) * R * .57, W + .0007], [l, .016, .0014], { r: 0, turn: [0, 0, a + PI / 2] })); } });
}
// the plates on one end of a bar, from x outwards (s: -1 or 1). sizes: [D, t, colour]
export function load(k, P, x, y, z, s, sizes) {
  if (k.lod > 2 && sizes.length) { const T = sizes.reduce((a, q) => a + q[1], 0); disc(k, P, [x + s * T / 2, y, z], sizes[0][0], T, sizes[0][2]); return x + s * T; }
  for (const [i, [D, t, colour]] of sizes.entries()) {
    const out = i === sizes.length - 1 || sizes[i + 1][0] < D - .03, inn = i === 0;
    disc(k, P, [x + s * t / 2, y, z], D, t - .002, colour, s > 0 ? [inn, out] : [out, inn]); x += s * t;
  }
  return x;
}
// a spring collar on a bar
export function collar(k, P, x, y, z, s) {
  k.near(0, () => { k.coil(P.chrome, [[x, y, z], [x + s * .001, y, z + .0001], [x + s * .03, y, z]], .006, .066, .011); for (const a of [.5, 1.3]) k.tube(P.chrome, [[x + s * .015, y + Math.cos(a) * .028, z + Math.sin(a) * .028], [x + s * .015, y + Math.cos(a) * .07, z + Math.sin(a) * .06]], .006, {}); });
}
// a barbell along x, its middle at (x, y, z): knurled where the hands go, shoulders, sleeves. half: from the middle to the outer face of a shoulder; sleeve: its length
export function barbell(k, P, [x, y, z], half, sleeve, sizes = [], clipped = true) {
  k.tube(P.chrome, [[x - half + .03, y, z], [x + half - .03, y, z]], .028, {});
  for (const s of pair) {
    k.tube(P.knurl, [[x + s * .19, y, z], [x + s * (half - .13), y, z]], .0306, { ends: false });
    turned(k, P.chrome, [[.014, 0], [.035, 0], [.038, .005], [.038, .027], [.035, .032], [0, .032]], [x + s * (half - .032), y, z], [0, 0, -s * PI / 2], [16, 10, 8, 6]);
    k.tube(P.chrome, [[x + s * (half - .002), y, z], [x + s * (half + sleeve), y, z]], .049, {});
    k.near(0, () => turned(k, P.black, [[.015, 0], [.013, .004], [0, .004]], [x + s * (half + sleeve + .0006), y, z], [0, 0, -s * PI / 2], [10]));
    if (sizes.length) { const to = load(k, P, x + s * half, y, z, s, sizes); if (clipped) collar(k, P, to + s * .003, y, z, s); }
  }
}
// a peg that plates are hung on, out of the side of an upright along x
export function peg(k, P, x, y, z, s, sizes = [], L = .2) {
  if (k.lod > 2) { if (sizes.length) load(k, P, x + s * .02, y, z, s, sizes); return; }
  k.box(P.frame, [x + s * .006, y, z], [.012, .09, .08], { r: 0 }); k.tube(P.chrome, [[x, y, z], [x + s * L, y + .004, z]], .048, {});
  k.near(0, () => { for (const q of pair) bolt(k, P, [x + s * .012, y + q * .032, z], [s * PI / 2], .012); });
  if (sizes.length) load(k, P, x + s * .02, y + .002, z, s, sizes);
}
// a pulley wheel of black nylon between two steel cheeks, turning about x; D across. turn: how the whole of it stands
export function pulley(k, P, at, D = .11, turn = [0]) {
  if (k.lod > 1) return;
  k.at(at, turn, () => {
    const R = D / 2, t = .026;
    turned(k, P.black, [[.012, -t / 2], [R - .003, -t / 2], [R, -t * .34], [R - .008, 0], [R, t * .34], [R - .003, t / 2], [.012, t / 2]], [0, 0, 0], [0, 0, PI / 2], [14, 10, 8, 6]);
    k.near(0, () => { for (const s of pair) { k.at([s * (t / 2 + .006), 0, 0], [PI / 2], () => k.extrude(P.frame, poly(k, [[-R * .5, -R * .34], [R * .5, -R * .34], [R * .42, R * 1.06], [-R * .42, R * 1.06]]), .005, { r: 0 })); bolt(k, P, [s * (t / 2 + .0085), 0, 0], [s * PI / 2], .014); } });
  });
}
// steel wire in its sheath
export function wire(k, P, points) { if (k.lod < 2) k.tube(P.cable, points, .0065, { ends: false }); }

// a stack of iron weights on two guide rods, its front towards +z: n of them, the selector rod down the middle, the pin in the one that was last chosen.
// (x, z): its middle; y: where the lowest begins; top: how high the rods go. Gives back the height of the eye the cable is fixed to
export function stack(k, P, [x, y, z], n, top, pick) {
  const w = .29, d = .095, T = .0265, H = y + .03 + n * T;
  k.near(2, () => { for (const s of pair) { k.near(0, () => turned(k, P.rubber, [[.03, 0], [.028, .03], [.012, .03]], [x + s * .09, y, z], [0], [12])); k.tube(P.chrome, [[x + s * .09, y - .02, z], [x + s * .09, top, z]], .02, {}); k.near(1, () => turned(k, P.black, [[.018, 0], [.016, .033], [0, .033]], [x + s * .09, top - .03, z], [0], [10, 8])); } });
  if (k.lod < 2) for (let i = 0; i < n; i++) {
    const yy = y + .03 + T * (i + .5), j = Math.sin(i * 37.7) * .0012;
    k.box(P.iron, [x + j, yy, z], [w, T - .0024, d], { r: k.lod ? 0 : .002, corner: 0 });
    k.near(0, () => { k.box(P.dark, [x + j, yy, z + d / 2 + .0004], [.016, .011, .0008], { r: 0 }); k.print([x + j + .1, yy, z + d / 2 + .0006], [.026, .016], 4, { paper: 0xc9c6b6 }); });
  }
  else k.box(P.iron, [x, y + .03 + n * T / 2, z], [w, n * T - .003, d], { r: 0 });
  // the plate on top of them all, and the rod that goes down through them
  k.box(P.steel, [x, H + .019, z], [w, .036, d + .004], { r: .004, corner: 0 });
  k.near(0, () => { for (const s of pair) turned(k, P.black, [[.021, 0], [.019, .018], [.01, .018]], [x + s * .09, H + .037, z], [0], [12]); });
  k.near(2, () => { k.tube(P.chrome, [[x, H + .03, z], [x, H + .12, z]], .022, {}); turned(k, P.bolt, [[.018, 0], [.018, .024], [0, .024]], [x, H + .11, z], [0], [12, 8, 6]); });
  const at = y + .03 + T * (Math.max(1, Math.min(n - 1, pick)) + .5);
  k.near(1, () => { k.tube(P.chrome, [[x, at, z + d / 2 - .004], [x, at, z + d / 2 + .038]], .0095, {}); turned(k, P.black, [[0, 0], [.012, 0], [.022, .006], [.022, .02], [.012, .026], [0, .026]], [x, at, z + d / 2 + .034], [0, PI / 2], [12, 8]); });
  k.near(0, () => k.cable(P.black, [[x + .004, at - .012, z + d / 2 + .04], [x + .05, at - .09, z + d / 2 + .055], [x + .09, at - .12, z + d / 2 + .04], [x + .13, y + .02, z + d / 2 + .02]], .006));
  return H + .134;
}
// for a shape a plate comes in: [across, thick, colour or null]
export const PLATE = { 25: [.45, .046, 0x8c2b24], 20: [.45, .044, null], 15: [.39, .04, 0x2c4a70], 10: [.33, .034, null], 5: [.23, .028, null] };
