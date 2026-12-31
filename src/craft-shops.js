// Crafted props (docs/models.md): the mall's.
import { poly, rect } from './kit.js';

const PI = Math.PI, pair = [-1, 1];

// A stacking chair: two loops of steel tube, a seat and a back of bent plywood. 0: beech, 1: stained dark, 2: moulded plastic on the same legs
const chair = (k, shape) => {
  const tube = k.of(shape === 1 ? 'powder' : 'chrome', shape === 1 ? 0x37383a : 0xb4b6b8, { wear: 1.2 }), ply = k.of('varnish', 0xffffff, { tint: 1, wear: 1.2, grime: .5 }), edge = k.of('ply', shape === 1 ? 0x9a7a60 : 0xc9a87c), foot = k.of('rubber', 0x343538), D = .0205;
  k.mirror(() => {
    // the back leg goes on up to carry the back; the front one turns in under the seat and meets it
    k.tube(tube, [[.205, .008, -.235], [.186, .425, -.165, .09], [.168, .8, -.245]], D); k.tube(tube, [[.2, .008, .215], [.183, .435, .15, .035], [.179, .43, -.165]], D);
    for (const [x, z, s] of [[.2055, -.236, -1], [.2005, .216, 1]]) k.lathe(foot, [[0, 0], [.0125, 0, .003], [.0135, .022, .002], [.0105, .024]], { at: [x, 0, z], turn: [0, s * .1] });
    k.near(1, () => { k.drum(foot, [.168, .797, -.2445], .0195, .006, { r: .002 }); });
  });
  for (const z of [.1, -.13]) k.tube(tube, [[-.18, .432, z], [.18, .432, z]], .016);
  const thick = shape === 2 ? .005 : .0105, seat = shape === 2 ? k.of('plastic', 0xffffff, { tint: 1, wear: .8, grime: .7 }) : ply, side = shape === 2 ? seat : edge;
  // the seat: hollowed where one sits, its front rolled down
  k.at([0, .454, .005], [0], () => k.bend(([x, y, z]) => [x, y - 3.2 * Math.max(0, z - .09) ** 2 + 1.3 * Math.max(0, -z - .1) ** 2 + .5 * x * x - .009 * Math.exp(-(x * x + (z + .03) ** 2) / .012), z], .4, () => k.box(seat, [0, 0, 0], [.4, thick, .405], { r: thick * .4, corner: .07, side })));
  k.at([0, .7, -.2165], [0, PI / 2 - .2], () => k.bend(([x, y, z]) => [x, y + 1.15 * x * x + .5 * z * z - .012, z], .3, () => k.box(seat, [0, 0, 0], [.4, thick, shape === 2 ? .26 : .19], { r: thick * .4, corner: shape === 2 ? .06 : .05, side })));
  k.near(1, () => { const rivet = k.of('chrome', 0xc2c4c4); for (const x of pair) { for (const z of [.1, -.13]) k.lathe(rivet, [[.0065, 0], [.0055, .002, .001], [0, .003]], { at: [x * .11, .4545 + (z < 0 ? -.0015 : -.004), z] }); for (const y of [-.035, .035]) k.at([x * .163, .7 + y, -.1975 - y * .2], [0, PI / 2 - .2 ], () => k.lathe(rivet, [[.0065, 0], [.0055, .002, .001], [0, .003]])); } });
};
const TIMBER = [0xb4906a, 0xa88764, 0x9c7a5a];

export const SHOPS = {
  cafechair: { size: [.46, .83, .54], shapes: 3, dress: (r, n) => [n === 2 ? r.pick([0x8c2f28, 0x2f4d63, 0xb7803a, 0x33383a]) : n ? r.pick([0x5e4234, 0x4f382c]) : r.pick(TIMBER)], make: (k, { shape }) => chair(k, shape) },
  // the same, put up on a table with its seat on the top of it
  upchair: { size: [-.23, -.38, -.28, .23, .48, .26], shapes: 3, dress: (r, n) => [n === 2 ? r.pick([0x8c2f28, 0x2f4d63, 0xb7803a, 0x33383a]) : n ? r.pick([0x5e4234, 0x4f382c]) : r.pick(TIMBER)], make: (k, { shape }) => k.at([0, .465, 0], [0, 0, PI], () => k.at([0, 0, 0], [0], () => chair(k, shape))) },

  // A shopping trolley, a hundred and eighty litres of it. It is pushed from -z
  trolley: {
    size: [.6, 1.06, 1.02], shapes: 2, dress: (r) => [r.pick([0xa82c24, 0x23508a, 0x2a6b48, 0x3a3c3e])],
    make(k, { shape, r }) {
      const wire = k.of('zinc', 0xb9bdbe, { grime: .7 }), tube = k.of('zinc', 0xa9adae, { grime: .7 }), grip = k.of('plastic', 0xffffff, { tint: 1, wear: 1.2 }), black = k.of('rubber', 0x323336), grey = k.of('plastic', 0x7d8182);
      const castor = { tyre: k.of('rubber', 0x5d6061, { grime: .9 }), hub: grey, fork: k.of('zinc', 0xa2a6a6, { grime: .8 }), stem: tube };
      // under it: a frame as wide as the wheels behind and narrow in front, so that one runs into the next
      const F = [[-.19, .15, .46], [.19, .15, .46], [.265, .15, -.4], [-.265, .15, -.4]]; k.tube(tube, F, .025, { closed: true, bend: .05 });
      F.forEach(([x, , z], i) => k.castor(castor, [x * .97, .143, z - (z > 0 ? .02 : -.03)], .115, { twin: false, yaw: i < 2 ? r.range(-1.3, 1.3) : r.range(-.15, .15) }));
      for (let i = 0; i < 5; i++) { const z = -.3 + i * .16, x = .262 - .075 * (z + .4) / .86; k.tube(wire, [[-x, .158, z], [x, .158, z]], .007); }
      // two posts up from the back wheels carry the basket and the handle
      k.mirror(() => { k.tube(tube, [[.262, .15, -.36], [.268, .48, -.33, .12], [.272, .94, -.435, .05], [.272, 1.0, -.47]], .026, { section: [.024, .034, .01], up: [0, 0, 1] }); k.tube(tube, [[.266, .47, -.325], [.2, .455, .28, .1], [.196, .45, .36]], .02); });
      // the basket: wider at the top and at the back
      const B = { y0: .47, y1: .9, xb: .245, xf: .175, Xb: .27, Xf: .205, zb: -.37, zf: .36, Zb: -.4, Zf: .47 }, q = B, d = .0042;
      const bl = [-q.xb, q.y0 - .02, q.zb], br = [q.xb, q.y0 - .02, q.zb], fl = [-q.xf, q.y0 + .03, q.zf], fr = [q.xf, q.y0 + .03, q.zf], Bl = [-q.Xb, q.y1, q.Zb], Br = [q.Xb, q.y1, q.Zb], Fl = [-q.Xf, q.y1 - .03, q.Zf], Fr = [q.Xf, q.y1 - .03, q.Zf];
      k.mesh(wire, [fr, br, Br, Fr], 25, 6, d); k.mesh(wire, [bl, fl, Fl, Bl], 25, 6, d); k.mesh(wire, [fl, fr, Fr, Fl], 15, 6, d); k.mesh(wire, [bl, br, fr, fl], 17, 9, d); k.mesh(wire, [br, bl, [-q.Xb + .01, q.y1 - .05, q.Zb + .03], [q.Xb - .01, q.y1 - .05, q.Zb + .03]], 17, 5, d);
      k.tube(wire, [Bl, [...Fl, .04], [...Fr, .04], Br], .0085); k.tube(wire, [bl, [...fl, .03], [...fr, .03], br], .0075); k.tube(wire, [Bl, bl], .0075); k.tube(wire, [Br, br], .0075);
      // the seat for a child, folded up against the back, with its plastic flap
      k.at([0, .72, -.335], [0, .16], () => { k.mesh(wire, [[-.2, -.12, 0], [.2, -.12, 0], [.2, .15, 0], [-.2, .15, 0]], 9, 4, .004, { rim: .007 }); k.box(grip, [0, .06, .008], [.36, .15, .005], { r: .002, up: 'z', corner: .02 }); });
      // corners of plastic, and the handle: a tube in a sleeve, worn where hands go, with a box for the coin
      k.near(2, () => { for (const [x, z] of [[q.Xf, q.Zf], [-q.Xf, q.Zf]]) k.drum(grip, [x * .97, q.y1 - .055, z - .012], .034, .05, { r: .006 }); });
      k.tube(tube, [[-.272, 1, -.47], [.272, 1, -.47]], .026); k.tube(grip, [[-.225, 1, -.47], [.225, 1, -.47]], .034, { ends: true }); k.mirror(() => k.box(grip, [.262, .995, -.468], [.05, .05, .05], { r: .012 }));
      k.box(k.of('plastic', 0x3a3c3e), [.115, 1.002, -.468], [.075, .05, .06], { r: .012 }); k.box(k.of('dark', 0x0c0c0c), [.115, 1.012, -.4375], [.026, .004, .002], { r: 0 });
      if (shape) k.cable(k.of('chrome', 0x9a9c9c), [[.14, .99, -.44], [.17, .87, -.42], [.18, .83, -.41], [.2, .9, -.4]], .005);
      k.box(k.of('print', 0xe4e0d2), [0, 1.0185, -.47], [.12, .001, .022], { r: 0 });
    },
  },
};
