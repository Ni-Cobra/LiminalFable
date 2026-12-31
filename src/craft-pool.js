// Crafted props (docs/models.md): the baths'.
import { rect } from './kit.js';

const PI = Math.PI, pair = [-1, 1];

export const POOL = {
  // A sun lounger of moulded resin, where there is no sun: 0 flat, 1 its back up two notches, 2 its back up high and a towel left on it. The head is at -z
  lounger: {
    size: [.76, 1.02, 2.04], shapes: 3, dress: (r) => [r.pick([0xe4e2d6, 0xdedcd2, 0xd5d8d4, 0xc9d3cf]), r.pick([0x6e8f9c, 0xb8584a, 0xd8d2c2, 0x7d8f6a])],
    make(k, { shape, r }) {
      const p = k.of('plastic', 0xffffff, { tint: 1, gloss: .35, wear: .4, grime: .8 }), chrome = k.of('steel', 0xa8aaa8), up = [0, .52, .95][shape], L = 1.9, W = .64, y = .335, hinge = -.22, back = L / 2 + hinge;
      // the side rails: one moulding from the feet to the hinge, a lip along the outside, bending down at the foot end
      const slat = (z, w = W - .07, t = 0) => { const n = [6, 3, 1, 1][k.lod]; k.tube(p, Array.from({ length: n + 1 }, (_, i) => { const x = (i / n - .5) * w; return [x, t - .012 * (1 - (x / (W / 2)) ** 2), z]; }), .05, { section: [.052, .013, .0045], up: [0, 1, 0] }); };
      k.mirror(() => {
        k.tube(p, [[W / 2 - .02, y - .075, L / 2 - .01], [W / 2 - .02, y, L / 2 - .05, .05], [W / 2 - .02, y, hinge - .02]], .05, { section: [.034, .058, .011], up: [0, 1, 0] });
        // legs like a shallow arch, thickened at the foot, with a rubber shoe
        for (const [z, s] of [[L / 2 - .22, 1], [hinge + .02, -1]]) {
          k.tube(p, [[W / 2 - .022, y - .01, z - s * .1], [W / 2 - .026, y - .1, z - s * .03, .06], [W / 2 - .008, .02, z + s * .045]], .05, { section: [.03, .062, .01], up: [0, .3, 1], size: (t) => [1, 1.25 - .35 * t] });
          k.box(k.of('rubber', 0x55585a), [W / 2 - .007, .011, z + s * .048], [.036, .022, .06], { r: .004 });
        }
      });
      for (const z of [L / 2 - .28, hinge + .06]) k.tube(p, [[-W / 2 + .03, y - .07, z], [W / 2 - .03, y - .07, z]], .03, { section: [.03, .04, .008], up: [0, 1, 0] });
      const n = 13, z1 = L / 2 - .06, z0 = hinge + .035; for (let i = 0; i < n; i++) slat(z0 + (z1 - z0) * i / (n - 1), W - .06, y + .02);
      k.box(p, [0, y - .012, L / 2 - .024], [W - .05, .05, .018], { r: .006 });
      // the back: its own frame on the hinge, held up by a bent rod in a rack
      k.at([0, y, hinge], [0, up], () => {
        k.tube(p, [[W / 2 - .062, 0, .0], [W / 2 - .062, 0, -back + .02, .07], [-W / 2 + .062, 0, -back + .02, .07], [-W / 2 + .062, 0, 0]], .04, { section: [.045, .03, .01], up: [0, 1, 0] });
        for (let i = 0; i < 8; i++) slat(-.045 - i * .083, W - .13, .02);
        k.mirror(() => k.drum(chrome, [W / 2 - .042, 0, 0], .018, .05, { turn: [0, 0, PI / 2] }));
      });
      if (up) { const m = back * .52, q = [0, y + Math.sin(up) * m - .02, hinge - Math.cos(up) * m]; k.tube(chrome, [[-.21, q[1], q[2]], [-.21, y - .02, q[2] - .11 - .04 * shape, .03], [.21, y - .02, q[2] - .11 - .04 * shape, .03], [.21, q[1], q[2]]], .011); }
      k.mirror(() => k.tube(p, [[W / 2 - .02, y - .01, hinge], [W / 2 - .02, y - .012, -L / 2 + .16]], .03, { section: [.026, .04, .008], up: [0, 1, 0] }));
      for (const z of [-L / 2 + .2]) { k.tube(p, [[-W / 2 + .03, y - .04, z], [W / 2 - .03, y - .04, z]], .03, { section: [.03, .036, .008], up: [0, 1, 0] }); k.mirror(() => k.wheel({ tyre: k.of('rubber', 0x494b4c, { grime: .8 }), hub: p }, [W / 2 + .004, .085, z], .17, .034, { rim: .7 })); k.mirror(() => k.tube(p, [[W / 2 - .03, y - .02, z], [W / 2 - .03, .085, z]], .03, { section: [.022, .046, .006], up: [0, 0, 1] })); }
      if (shape === 2) {
        const c = k.of('terry', 0xffffff, { tint: 2, grime: .5 }), m = back / 2, solids = [{ box: [0, y - .1, .36, W + .012, .272, 1.2] }, { rod: [-.3, y - .05, hinge, .3, y - .05, hinge, .08] }];
        for (let i = 0; i < 9; i++) { const t = .04 + i * .085; solids.push({ rod: [-.27, y + Math.sin(up) * t - .02, hinge - Math.cos(up) * t, .27, y + Math.sin(up) * t - .02, hinge - Math.cos(up) * t, .046] }); }
        k.cloth(c, [.13, y + .42, .5], [.62, 1.1], { solids, crumpled: .3, turn: .35, thick: .012, stiff: .35 });
      }
    },
  },

  // A ring to be thrown to somebody, on its board on the wall: h is how high its middle hangs, the wall is at -d/2
  lifering: {
    size: (w, d, h) => [-.42, h - .46, -d / 2, .42, h + .46, -d / 2 + .2], sized: true, shapes: 2, dress: (r) => [r.pick([0xd4521f, 0xc83a22, 0xd9d6ca])],
    make(k, { shape, d, h, r }) {
      const white = 0xdedbcf, a = r.range(-.25, .25), skin = k.of('vinyl', 0xffffff, { tint: 1, wear: .7, grime: .7, gloss: .2 }), band = k.of('canvas', white, { grime: .6 }), rope = k.of('canvas', 0xcfc7ae, { grime: .8 }), R = .29, T = [.13, .105];
      k.at([0, h, -d / 2], [0], () => {
        if (!shape) { k.box(k.of('melamine', 0xc9ccc6, { grime: .8 }), [0, 0, .009], [.78, .84, .018], { r: .002, corner: .03, up: 'z' }); for (const x of pair) for (const y of pair) k.screw(k.of('chrome', 0xaaaaaa), [x * .35, y * .38, .018], .012); }
        // hooks: two bent flats under it, one over it
        const hook = k.of('zinc', 0xa9adac); for (const s of pair) k.at([s * .1, R - .045 - .02, .018], [0], () => { k.tube(hook, [[0, -.05, .002], [0, 0, .002, .004], [0, -.004, .125, .02], [0, .05, .135]], .02, { section: [.03, .004, .001] }); k.screw(hook, [0, -.035, .004], .01, [0], 'hex'); });
        k.at([0, 0, .018 + T[1] / 2 + .006], [0, 0, a], () => {
          const ring = (f, from, to, grow = 0, n = null) => { const m = n || Math.max(4, k.steps(R + T[0] / 2, to - from)); k.sweep(f, Array.from({ length: m + (to - from > 6.2 ? 0 : 1) }, (_, i) => { const q = from + (to - from) * i / m; return [R * Math.sin(q), R * Math.cos(q), 0]; }), oval(k, T[0] + grow, T[1] + grow), { closed: to - from > 6.2, ends: false }); };
          ring(skin, 0, 2 * PI);
          for (let i = 0; i < 4; i++) { const q = PI / 4 + i * PI / 2; ring(band, q - .13, q + .13, .003, [6, 3, 2, 2][k.lod]); }
          // the grab line: held at the bands, hanging through between them (down is down, whichever way the ring was hung)
          const down = [-Math.sin(a), -Math.cos(a)]; for (let i = 0; i < 4; i++) { const q0 = PI / 4 + i * PI / 2, q1 = q0 + PI / 2, O = R + T[0] / 2 + .004, P = (q, s) => [O * Math.sin(q) * s, O * Math.cos(q) * s, .012], A = P(q0, 1), B = P(q1, 1), m = (q0 + q1) / 2, g = .055, M = [O * 1.03 * Math.sin(m) + down[0] * g, O * 1.03 * Math.cos(m) + down[1] * g, .03]; const l = Math.hypot(M[0], M[1]); if (l < O + .012) { M[0] *= (O + .012) / l; M[1] *= (O + .012) / l; } k.cable(rope, [A, [(A[0] + M[0]) / 2 * 1.04, (A[1] + M[1]) / 2 * 1.04, .024], M, [(B[0] + M[0]) / 2 * 1.04, (B[1] + M[1]) / 2 * 1.04, .024], B], .011); }
        });
      });
    },
  },
};
const oval = (k, w, h) => { const n = Math.max(6, k.steps(w / 2, 2 * PI)); return Array.from({ length: n }, (_, i) => { const a = i / n * 2 * PI, c = Math.cos(a), s = Math.sin(a), l = Math.hypot(c * h, s * w); return [c * w / 2, s * h / 2, c * h / l, s * w / l, c * h / l, s * w / l, 0]; }); };
