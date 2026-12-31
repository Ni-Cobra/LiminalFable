// Loose objects share the furniture recipes. Compose the rotations of the object
// and its parts in the worker, including for rods, handles and sloped keypads.
import { model } from './models.js';
import { WHOLE, boundsOf } from './crafted.js';

const sizes = {
  radio: [.44, .18, .273], flask: [.122, .122, .322], phone: [.23, .26, .18],
  suitcase: [.64, .21, .486], fan: [.334, .23, .465],
  files: [.5, .36, 1.36], chair: [1, 1, .91], cartons: [1, .5, .84],
  // the sports centre's
  dumbbell: [.13, .34, .15], kettlebell: [.2, .2, .3], plate: [.05, .42, .42], barbell: [1.6, .42, .42],
  football: [.22, .22, .22], basketball: [.24, .24, .24], tennis: [.066, .066, .066], volleyball: [.21, .21, .21],
  medicine: [.3, .3, .3], bowling: [.216, .216, .216], bat: [.07, .86, .07], racket: [.27, .68, .03], cone: [.24, .24, .32],
  shoe: [.1, .29, .14], bottle: [.075, .075, .24], paddle: [.16, .26, .03], skipping: [.7, .4, .03], javelin: [.03, .03, 2.3], hoop: [1.2, .5, 1.1],
  bench: [1.5, .5, .45], treadmill: [1, 2, 1.3], bike: [.5, 1, 1.15], hurdle: [1, .5, .8], box: [1, 1, .75], press: [2, 1.5, 1.1],
};

// What gives when somebody walks into it (loose.js), by the name of its model. way: ROLL on castors, TIP over and lie there, SKID along the
// floor when kicked, SHOVE (it goes as far as it is pushed), BALL, SWAY where it stands. half: half its width and depth (m; else it is as big as its
// place), high: how high it is, heft: how much of somebody's pace it takes, 0..1. foot: from its middle to the edge it goes over, lie: how
// far over it lies in the end (rad), round: it rolls then, flat: it only goes over forwards or backwards (side: or to its sides). sound: loose.js
export const ROLL = 0, TIP = 1, SKID = 2, SHOVE = 3, BALL = 4, SWAY = 5;
const PI2 = Math.PI / 2;
const over = (foot, high, o) => ({ way: TIP, half: [foot, foot], foot, high, heft: 0, lie: PI2, round: true, ...o }), slides = (w, d, high, sound, heft = 0) => ({ way: SKID, half: [w, d], high, heft, sound });
const ball = (R, heft = 0) => ({ way: BALL, half: [R, R], high: 2 * R, heft, sound: 'bounce' });
export const GIVES = {
  chair: { way: ROLL, half: [.3, .3], high: .9, heft: .16, sound: 'castor' },
  rack: { way: ROLL, high: 1.3, heft: .3, sound: 'hangers' }, rollcage: { way: ROLL, high: 1.6, heft: .42, sound: 'cage' }, cart: { way: ROLL, high: 1, heft: .4, sound: 'cage' },
  trolley: { way: ROLL, half: [.29, .42], high: 1, heft: .3, sound: 'cage' },
  case: { way: ROLL, half: [.23, .14], high: .7, heft: .1, sound: 'castor' },
  cartons: { way: SHOVE, high: .84, heft: .4, sound: 'carton' }, shapes: { way: SHOVE, high: .6, heft: .25, sound: 'foam' },
  rocker: { way: SWAY, high: .75, heft: 0, sound: 'spring', far: .3, stiff: 90, drag: 1.5 }, ropes: { way: SWAY, high: .95, heft: 0, sound: 'post', far: .07, stiff: 260, drag: 3.2 },
  gymrack: { way: ROLL, high: 1.1, heft: .3, sound: 'cage' }, gymbin: { way: ROLL, high: .95, heft: .22, sound: 'castor' }, gymscrub: { way: SHOVE, high: 1.1, heft: .5, sound: 'scrape' },
  playstack: { way: SHOVE, half: [.2, .2], high: 1, heft: .18, sound: 'scrape' }, playdress: { way: SHOVE, high: .7, heft: .3, sound: 'carton' }, playeasel: over(.2, 1.1, { half: [.34, .2], sound: 'wood', round: false, flat: true }),
  playboat: { way: SWAY, high: .6, heft: .1, sound: 'spring', far: .12, stiff: 60, drag: 1.2 },
  airchair: { way: ROLL, half: [.34, .4], high: .95, heft: .16, sound: 'castor' }, airbin: over(.21, .85, { sound: 'hollow' }), airscrub: { way: SHOVE, high: 1.05, heft: .6, sound: 'scrape' },
  // (hang: it hangs from so far up, m)
  swingseat: { way: SWAY, half: [.24, .12], high: 1.5, heft: 0, sound: 'chain', far: .62, stiff: 5.2, drag: .45, hang: 2.2 },
  cafechair: { way: SHOVE, half: [.2, .21], high: .8, heft: .1, sound: 'scrape' },
  smallchair: { way: SHOVE, half: [.17, .17], high: .64, heft: .12, sound: 'scrape' },
  basket: over(.13, .3, { sound: 'tin', lie: PI2 + .1 }), cone: over(.115, .32, { sound: 'hollow', lie: PI2 + .27 }), bottle: over(.037, .24, { sound: 'hollow' }), flask: over(.061, .32, { sound: 'tin' }),
  plate: over(.026, .42, { half: [.026, .2], sound: 'iron', round: false, flat: true, side: true, heft: .2 }),
  hurdle: over(.2, .8, { half: [.46, .2], sound: 'post', round: false, flat: true, heft: .1 }),
  bat: slides(.035, .43, .07, 'wood'), racket: slides(.13, .33, .03, 'wood'), shoe: slides(.06, .14, .13, 'shoe'), paddle: slides(.08, .12, .03, 'wood'), skipping: slides(.25, .15, .03, 'shoe'), dumbbell: slides(.07, .15, .15, 'iron', .1), kettlebell: slides(.1, .1, .3, 'iron', .15),
  // (the baths': what floats goes on over the edge, and lies on the water)
  bathchair: { way: SHOVE, half: [.26, .26], high: .82, heft: .1, sound: 'scrape' }, wetsign: over(.2, .62, { half: [.135, .2], sound: 'hollow', round: false, flat: true }),
  float: { ...slides(.145, .19, .04, 'foam'), floats: true }, towel: slides(.25, .18, .08, 'cloth'), slipper: slides(.05, .13, .06, 'shoe'), bucket: over(.12, .27, { sound: 'hollow' }),
  phone: slides(.11, .13, .15, 'tin', .05),
  // (on: it stands on furniture, and slides or goes over when that is walked into, and off the edge of it in the end)
  mug: { ...slides(.045, .045, .1, 'china'), on: true }, pencils: { ...slides(.045, .045, .14, 'hollow'), on: true }, deskphone: { ...slides(.11, .13, .15, 'tin'), on: true },
  deskflask: over(.061, .32, { sound: 'tin', on: true }), deskbottle: over(.037, .24, { sound: 'hollow', on: true }),
  sheet: slides(.12, .15, .02, 'paper'),
  // (what the offices, the baths and the mall have been left with: models-lived.js)
  whiteboard: { way: ROLL, half: [1, .24], high: 1.9, heft: .3, sound: 'castor' }, posttrolley: { way: ROLL, high: 1, heft: .3, sound: 'cage' },
  laundrycart: { way: ROLL, high: .95, heft: .3, sound: 'cage' }, lanereel: { way: ROLL, high: 1.1, heft: .45, sound: 'cage' }, scrubber: { way: ROLL, high: 1.1, heft: .55, sound: 'cage' },
  mopbucket: { way: ROLL, half: [.17, .23], high: .5, heft: .14, sound: 'castor' },
  partitions: { way: SHOVE, high: 1.5, heft: .35, sound: 'scrape' }, archive: { way: SHOVE, high: 1.15, heft: .45, sound: 'carton' }, tileboxes: { way: SHOVE, high: .65, heft: .55, sound: 'carton' },
  kickboards: { way: SHOVE, high: .65, heft: .2, sound: 'foam' }, shopbaskets: { way: SHOVE, half: [.2, .15], high: .9, heft: .15, sound: 'hollow' },
  coatstand: over(.19, 1.75, { half: [.16, .16], sound: 'post', round: false, heft: .1 }), deadplant: over(.15, .9, { half: [.17, .17], sound: 'hollow', heft: .12 }), fakeplant: over(.18, 1.35, { half: [.2, .2], sound: 'hollow', round: false, heft: .12 }),
  suitcase: over(.1, .5, { half: [.33, .11], sound: 'carton', round: false, flat: true }),
  shopbasket: slides(.21, .14, .3, 'hollow'), binders: slides(.3, .3, .1, 'carton', .1), paintpots: slides(.38, .3, .2, 'tin', .2),
  football: ball(.11), basketball: ball(.12), tennis: ball(.033), volleyball: ball(.105), medicine: ball(.15, .15), bowling: ball(.108, .15),
};
export const GIVING = Object.keys(GIVES);
export const HEAD = 14;   // numbers to one of them, as the worker sends it (details.js `gives`)

// Unit quaternion, local pitch followed by yaw.
export function rotation(yaw, pitch = 0) {
  const s = Math.sin(yaw / 2), c = Math.cos(yaw / 2), t = Math.sin(pitch / 2), u = Math.cos(pitch / 2);
  return [c*t, s*u, -s*t, c*u];
}

export function compose([x, y, z, w], [a, b, c, d]) {
  return [w*a + x*d + y*c - z*b, w*b - x*c + y*d + z*a,
    w*c + x*b - y*a + z*d, w*d - x*a - y*b - z*c];
}

function rotate([a, b, c, d], x, y, z) {
  const u = 2*(b*z - c*y), v = 2*(c*x - a*z), w = 2*(a*y - b*x);
  return [x + d*u + b*w - c*v, y + d*v + c*u - a*w, z + d*w + a*v - b*u];
}

// No additional collision cells. The clear space in front of a wall is narrow,
// and a floor object must be lower than a step. Measure the rotated assembly
// before placing it, so even a sideways one stays within those limits.
// `o`, for the sports centre: `sink` how deep the thing may be in a ceiling (a floor may lie on top of it),
// `out` how far out of a wall, `top` how high up one, `show` how much of it a floor may leave standing.
export function loose(name, surface, r, emit, x = 0, y = 0, z = 0, o = {}) {
  const wall = surface === 'wall', ceiling = surface === 'ceiling', upright = surface === 'upright';
  const file = name === 'files';
  const turn = r.range(-1, 1) * (file ? .09 : wall || upright ? .48 : Math.PI);
  const tilt = upright ? 0 : r.range(-1, 1) * (file ? .09 : wall ? .52 : 1.38);
  const roll = upright ? 0 : r.range(-1, 1) * (file ? .65 : Math.PI);
  const pose = compose(rotation(turn, tilt), [0, 0, Math.sin(roll / 2), Math.cos(roll / 2)]);
  const parts = [], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  model(name, ...sizes[name], r, (u, v, t, w, h, d, color, mat, yaw = 0, pitch = 0, round) => {
    const p = rotate(pose, u, v, t), q = compose(pose, rotation(yaw, pitch));
    if (round === WHOLE) { const s = boundsOf(mat); for (let k = 0; k < 8; k++) { const c = rotate(q, w * s[k & 1 ? 3 : 0], w * s[k & 2 ? 4 : 1], w * s[k & 4 ? 5 : 2]); for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i] + c[i]); hi[i] = Math.max(hi[i], p[i] + c[i]); } } parts.push({ p, w, h, d, color, mat, round, q }); return; }
    const a = rotate(q, w/2, 0, 0), b = rotate(q, 0, h/2, 0), c = rotate(q, 0, 0, d/2);
    for (let i = 0; i < 3; i++) {
      const extent = round === 2 ? w / 2 : Math.abs(b[i]) + (round ? Math.hypot(a[i], c[i]) : Math.abs(a[i]) + Math.abs(c[i]));
      lo[i] = Math.min(lo[i], p[i] - extent);
      hi[i] = Math.max(hi[i], p[i] + extent);
    }
    parts.push({ p, w, h, d, color, mat, round, q });
  });
  x -= (lo[0] + hi[0]) / 2;
  if (wall) {
    const depth = hi[2] - lo[2];
    // Don't break through the other face of a single-cell partition.
    if (depth > (o.out ? .45 + o.out : .64)) return;
    y += r.range(file ? -.16 : .18, (o.top || 1.91) - (hi[1] - lo[1])) - lo[1];
    z += Math.max(depth - .49, Math.min(o.out ? r.range(.06, o.out) : r.range(.085, .15), depth * .72)) - hi[2];
  } else {
    z -= (lo[2] + hi[2]) / 2;
    const span = hi[1] - lo[1];
    if (upright) y -= lo[1];
    else if (ceiling) y -= lo[1] + Math.min(o.sink || .59, span * r.range(.39, .82));
    else {
      const show = o.show || .15;
      if (span > .39 + show) return;  // leave the underside of a 40 cm slab intact
      y += Math.max(span - .39, Math.min(show, span * r.range(.33, .77))) - hi[1];
    }
  }
  for (const { p, w, h, d, color, mat, round, q } of parts)
    emit(x + p[0], y + p[1], z + p[2], w, h, d, color, mat, 0, 0, round, q);
}
