// Parametric assemblies in metres. Origin at the centre of the footprint on the floor,
// +z faces the room. These are put together out of boxes, cylinders and balls; what is modelled is in crafted.js, and takes their place (docs/models.md).
// emit(x,y,z, width,height,depth, sRGB, finish, yaw,pitch, round): round true is a cylinder, 2 a ball
// (finish 20 and up: how its panels are drawn, materials.js)
import { MODELS } from './models-terminal.js';
import { METROMODELS } from './models-metro.js';
import { PLAYMODELS } from './models-play.js';
import { TRACES } from './models-traces.js';
import { LIVED } from './models-lived.js';
import { GYMMODELS } from './models-gym.js';
import { isCrafted, put } from './crafted.js';

const WOOD = 1, METAL = 2, FABRIC = 3, OPAL = 4, NET = 9;
const ink = 0x242729, rubber = 0x141519, chrome = 0xb7bbb8, enamel = 0xd4cfc0;
const oak = 0x956844, walnut = 0x634331, brass = 0xb29862, paper = 0xe6dfc9;
const pair = [-1, 1], PI = Math.PI;

// name, how wide, finish, colour
export const BALLS = [['football', .22, 20, 0xe4e2da], ['basketball', .24, 21, 0xb35a26], ['tennis', .066, 22, 0xc6d63c], ['volleyball', .21, 23, 0xd9d2b4],
  ['medicine', .3, 24, 0x6b4a34], ['bowling', .216, 25, 0x24283a]];

export const asked = { by: null };   // (tools/audit.mjs counts here what is asked for, and how large)
export function model(name, w, d, h, r, box) {
  asked.by?.(name, w, d, h);
  if (isCrafted(name)) { put(name, w, d, h, r, box); return; }   // (modelled, not put together out of boxes: crafted.js)
  const rod = (x, y, z, diameter, length, color = chrome, pitch = 0, yaw = 0) =>
    box(x, y, z, diameter, length, diameter, color, METAL, yaw, pitch, true);
  if (Object.hasOwn(MODELS, name)) { MODELS[name](w, d, h, r, box, rod); return; }   // (the terminal's)
  if (Object.hasOwn(METROMODELS, name)) { METROMODELS[name](w, d, h, r, box, rod); return; }   // (the metro's under it)
  if (Object.hasOwn(PLAYMODELS, name)) { PLAYMODELS[name](w, d, h, r, box, rod); return; }   // (the playground's gardens and school)
  if (Object.hasOwn(TRACES, name)) { TRACES[name](w, d, h, r, box, rod); return; }   // (what is left of what there was, and what bathers leave)
  if (Object.hasOwn(LIVED, name)) { LIVED[name](w, d, h, r, box, rod); return; }   // (what the offices, the baths and the mall have been left with)
  if (Object.hasOwn(GYMMODELS, name)) { GYMMODELS[name](w, d, h, r, box, rod); return; }   // (the sports centre's)
  const wood = r.pick([oak, walnut, 0x86563d, 0x906645]);
  const cloth = r.pick([0x704744, 0x536663, 0x484658, 0x786754, 0x585644]);
  const legs = (height, size, color) => {
    for (const a of pair) for (const b of pair)
      box(a * (w / 2 - .09), height / 2, b * (d / 2 - .09), size, height, size, color, color === ink ? METAL : WOOD);
  };
  const drawers = (x, z, width, n, top, color, mat) => {
    for (let j = 0; j < n; j++) {
      const dh = (top - .1) / n, y = .06 + dh * (j + .5);
      box(x, y, z, width - .02, dh - .012, .032, color, mat);
      const pull = mat === WOOD ? brass : chrome;
      box(x, y + dh * .18, z + .039, .135, .021, .017, pull, METAL);
      for (const s of pair) box(x + s * .054, y + dh * .18, z + .024, .015, .02, .026, pull, METAL);
      if (mat === METAL && dh > .2) {
        box(x, y - .025, z + .018, .109, .053, .007, ink, METAL);
        box(x, y - .025, z + .023, .094, .039, .004, paper);
      }
    }
  };
  const ball = ([, D, mat, c], x, y, z, color = c) => box(x, y, z, D, D, D, color, mat, r.range(-PI, PI), r.range(-PI, PI), 2);
  switch (name) {
    case 'measure':   // (somebody 1.75 m tall, for tools/audit.mjs to stand things beside; nowhere in the game)
      for (const s of pair) { rod(s * .09, .42, 0, .13, .84, 0x3c4048); rod(s * .23, 1.13, 0, .08, .62, 0x5a5f66); }
      box(0, 1.14, 0, .36, .6, .2, 0x5a5f66); rod(0, 1.47, 0, .1, .12, 0x9a7c66); box(0, 1.635, 0, .2, .23, .2, 0x9a7c66, 0, 0, 0, 2);
      break;
    case 'doorframe': {   // (an opening `w` wide in a wall that does not come up to its head)
      const trim = 0x755a3c;
      for (const s of pair) box(s * (w / 2 + .024), h / 2, 0, .075, h, .13, trim, WOOD);
      box(0, h + .036, 0, w + .15, .075, .15, trim, WOOD);
      break;
    }
    case 'bed':
      legs(.21, .075, walnut);
      box(0, .268, 0, w - .04, .255, d - .07, wood, WOOD);
      box(0, .51, -d / 2 + .05, w - .03, .87, .084, wood, WOOD);
      box(0, .458, .039, w - .085, .18, d - .133, 0xd7cfba, FABRIC);
      for (const s of pair) box(s * w * .225, .601, -d / 2 + .36, w * .4, .139, .41, paper, FABRIC, r.range(-.09, .09), .07);
      box(0, .57, .345, w - .036, .107, d - .72, cloth, FABRIC);
      for (const s of pair) box(s * (w / 2 - .027), .46, .344, .048, .271, d - .745, cloth, FABRIC);
      box(0, .934, .05 - d / 2, w - .012, .045, .099, walnut, WOOD);
      box(0, .626, .48 - d / 2 + .36, w - .029, .08, .195, 0xb7aa91, FABRIC);
      break;
    case 'machine':
      box(0, h / 2, -.02, .49, h - .05, .45, enamel);
      box(0, .021, -.02, .463, .042, .422, ink);
      box(0, h - .019, -.014, .498, .038, .47, enamel);
      box(0, .747, .206, .482, .124, .022, 0xaaa79a);
      box(-.13, .751, .218, .18, .081, .016, enamel);
      box(-.13, .771, .226, .135, .022, .012, ink);
      for (let j = 0; j < 3; j++) rod(.001 + j * .032, .73, .219, .024, .023, enamel, PI / 2);
      rod(0, .42, .211, .392, .047, chrome, PI / 2);
      rod(0, .42, .235, .306, .018, ink, PI / 2);
      rod(0, .42, .244, .245, .009, 0x2d3f43, PI / 2);
      box(.167, .42, .231, .033, .097, .027, enamel);
      rod(.136, .756, .224, .078, .047, chrome, PI / 2);
      break;
    case 'basin':
      // Recessed ceramic sink on a narrow pedestal, with a trap to the wall.
      box(0, .344, .012, .218, .688, .236, enamel);
      box(0, .661, 0, .844, .113, .44, enamel);
      box(0, .753, -.192, .855, .175, .104, enamel);
      box(0, .758, .195, .855, .154, .062, enamel);
      for (const s of pair) {
        box(s * .373, .762, .011, .107, .151, .358, enamel);
        rod(s * .239, .874, -.189, .049, .088);
        box(s * .239, .912, -.189, .098, .017, .024, chrome, METAL);
      }
      rod(0, .371, -.16, .08, .184, chrome, PI / 2);
      rod(0, .721, -.028, .06, .012, ink);
      rod(0, .905, -.185, .046, .156);
      rod(0, .967, -.104, .04, .188, chrome, PI / 2);
      rod(0, .946, -.025, .04, .046);
      break;
    case 'bath':
      box(0, .098, 0, w - .044, .196, d - .023, enamel);
      for (const s of pair) {
        box(0, .367, s * .441, w - .035, .364, .103, enamel);
        box(s * (w / 2 - .075), .366, 0, .114, .364, .842, enamel);
        rod(s * .148, .591, -.433, .048, .098);
        box(s * .148, .636, -.433, .098, .019, .025, chrome, METAL);
      }
      rod(0, .196, -.256, .08, .015, ink);
      rod(0, .642, -.432, .042, .212);
      rod(0, .74, -.33, .039, .227, chrome, PI / 2);
      rod(0, .719, -.231, .039, .055);
      break;
    case 'planter':
      box(0, .325, 0, w - .17, .65, d - .17, 0x907567);
      box(0, .636, 0, w - .012, .128, d - .012, enamel);
      box(0, .704, 0, w - .2, .014, d - .2, 0x322921);
      for (const s of pair) {
        box(0, .51, s * (d / 2 - .078), w - .128, .046, .028, brass, METAL);
        box(s * (w / 2 - .078), .51, 0, .028, .045, d - .128, brass, METAL);
      }
      // Three crowns with leaves that taper, fold along the midrib and
      // droop as they get further from the centre.
      for (let j = 0; j < 3; j++) for (let i = 0; i < 27; i++) {
        const a = i * 2.4 + j, bend = .14 + i * .041, len = r.range(.82, 1.38) * (1 - j * .16);
        const offset = len * Math.sin(bend) * .5;
        box((j-1)*.36 + Math.sin(a) * offset, .695 + len * Math.cos(bend) * .5, Math.cos(a) * offset,
          .127, len, .016, r.pick([0x425835, 0x2d452b, 0x66714a, 0x566039]), 6, a, bend);
      }
      break;
      break;
    case 'hooks':
      box(0, 1.66, -.226, w * .65, .103, .052, enamel);
      for (let j = -1; j <= 1; j++) {
        const x = j * w * .233;
        rod(x, 1.657, -.139, .022, .142, chrome, PI / 2);
        rod(x, 1.68, -.079, .02, .052);
        rod(x, 1.703, -.079, .03, .014);
      }
      if (r() < .24) {
        // A single wire hanger on the middle peg.
        rod(0, 1.583, -.126, .009, .153, ink);
        for (const s of pair) rod(.102 * s, 1.464, -.126, .008, .228, ink, 1.11, -s * PI / 2);
        rod(0, 1.414, -.126, .008, .409, ink, PI / 2, PI / 2);
      }
      break;
    case 'rib': {
      // Narrow bronze cross rail, paired metal stays, stepped opal pendants.
      const railY = h - .66;
      box(0, railY, 0, w - .01, .16, .164, 0x64564c, METAL);
      box(0, railY - .081, 0, w - .012, .031, .177, brass, METAL);
      for (const s of pair) {
        const x = s * w * .34, drop = Math.min(1.86, h - 5.2);
        for (const offset of [-.091, .091]) {
          // Anchor outside the widest skylight, even in a narrow hall.
          const mount = s * (w / 2 - .23) + offset;
          rod(mount, h - .31, 0, .026, .62, ink);
          rod(mount, h - .016, 0, .091, .036, chrome);
        }
        rod(x, railY - drop / 2, 0, .025, drop, ink);
        const y = railY - drop;
        rod(x, y, 0, .49, .063, 0x7d6953);
        rod(x, y - .055, 0, .476, .052, 0xc3ac8b);
        box(x, y - .151, 0, .451, .25, .451, 0xffe6bc, OPAL, 0, 0, true);
        rod(x, y - .28, 0, .471, .026, brass);
        box(x, y - .331, 0, .31, .092, .31, 0xffe6bc, OPAL, 0, 0, true);
        rod(x, y - .383, 0, .16, .019, brass);
      }
      break;
    }
    case 'front': {
      const tone = r.pick([0x364b48, 0x703e37, 0x53463f, 0x4c575c, 0x363238]);
      const y = Math.min(h - .19, 3.26);
      box(0, y, -.21, w - .025, .35, .168, tone, METAL);
      for (const s of pair) {
        box(0, y + s * .166, -.115, w - .02, .031, .044, brass, METAL);
        box(s * (w / 2 - .12), y / 2, -.222, .153, y, .132, tone, METAL);
        box(s * (w / 2 - .12), y / 2, -.149, .024, y, .028, brass, METAL);
      }
      if (r() < .44) box(0, y - .113, -.121, w * .88, .024, .03, 0xffce96, OPAL);
      break;
    }
    // ---------------------------------------------------------------- the mall's big rooms
    // (OPAL glows as far as the light where it hangs lets it: a light box is lit by a ghost light set in front of it,
    // and is dead without one)
    case 'menu': {   // light boxes over a counter, side by side, with nothing on them
      const n = Math.max(1, Math.round(w / 1.3)), p = w / n, tint = r.pick([0x9c958a, 0x9c958a, 0x8f979c, 0x9c8a72, 0x98a08e]);
      box(0, h / 2, -.05, w, h, .1, ink, METAL);
      for (let j = 0; j < n; j++) box((j - (n - 1) / 2) * p, h / 2, .012, p - .07, h - .09, .05, tint, OPAL);
      for (const s of pair) { box(0, h / 2 + s * (h / 2 - .01), .02, w + .008, .03, .09, chrome, METAL); rod(s * (w / 2 - .4), h + .2, -.03, .022, .42, ink); }   // (what it hangs by goes on up into the ceiling)
      break;
    }
    case 'poster': {   // a frame with a tube behind it and no picture in it
      box(0, h / 2, .03 - d / 2, w, h, .06, 0x3a3029, METAL);
      box(0, h / 2, .065 - d / 2, w - .12, h - .12, .03, 0x8e8b82, OPAL);
      for (const s of pair) { box(s * (w / 2 - .027), h / 2, .07 - d / 2, .06, h + .008, .07, brass, METAL); box(0, h / 2 + s * (h / 2 - .027), .068 - d / 2, w - .004, .06, .068, brass, METAL); }
      break;
    }
    case 'marquee': {   // the sign over the way in to a screen, blank as well
      box(0, h / 2, 0, w, h, d - .1, 0x2a2224, METAL);
      box(0, h / 2, d / 2 - .06, w - .1, h - .12, .03, 0xa08a6a, OPAL);
      const n = Math.round(w / .16);
      for (let j = 0; j < n; j++) for (const s of pair) rod((j - (n - 1) / 2) * .16, h / 2 + s * (h / 2 - .03), d / 2 - .04, .035, .03, r() < .7 ? 0xffd9a0 : 0x4a4034, PI / 2);
      break;
    }
    case 'screen':
      box(0, h / 2, 0, w, h, .06, 0x7d848e, OPAL);
      break;
    case 'servery': {   // a steel counter, a rail to push a tray along, a pane between you and what is not there
      const steel = 0xa3a6a4;
      const skin = r.pick([0x7c4a36, 0x3f5e59, 0x77694f, 0x5c6062]), n = Math.max(1, Math.round(w / .8));
      box(0, (h - .05) / 2 + .05, -.03, w - .01, h - .05, d - .12, 0x2b2c2c, 0);
      for (let k = 0; k < n; k++) box((k + .5 - n / 2) * (w - .02) / n, h * .5 + .06, d / 2 - .1, (w - .02) / n - .012, h - .26, .03, skin);   // (laminate, a panel at a time)
      box(0, h - .1, d / 2 - .085, w - .02, .05, .02, steel, METAL);
      box(0, .05, -.04, w - .04, .1, d - .16, ink);
      box(0, h - .02, 0, w, .045, d, steel, METAL);
      for (let j = 0; j < 3; j++) rod(0, h - .2, d / 2 + .05 + j * .08, .025, w - .06, chrome, PI / 2, PI / 2);
      for (let x = -w / 2 + .3; x < w / 2; x += 1.2) box(x, h - .24, d / 2 + .1, .03, .04, .26, steel, METAL);
      for (let x = -w / 2 + .1; x <= w / 2; x += (w - .2) / Math.max(1, Math.round(w / 1.6))) rod(x, h + .2, .04, .03, .4, chrome);
      box(0, h + .21, .05, w - .16, .34, .012, 0x9fb4b4, 5);
      box(0, h + .4, 0, w - .1, .02, .34, steel, METAL);
      break;
    }
    case 'galley':
      box(0, h / 2, 0, w - .01, h - .08, d - .06, 0x8d908e, METAL);
      box(0, h - .02, 0, w, .04, d, 0xb0b3b0, METAL);
      box(0, h + .35, .03 - d / 2, w - .02, .7, .03, 0x9c9f9d, METAL);
      for (let x = -w / 2 + .5; x < w / 2; x += 1) { box(x, h * .45, d / 2 - .02, .94, h * .62, .02, 0x9a9d9b, METAL); box(x, h * .72, d / 2 + .005, .5, .02, .03, chrome, METAL); }
      box(0, 2.3, .05, w - .1, .42, d + .1, 0x929592, METAL);
      break;
    case 'seats': {
      // A stretch of a row, the seats tipped up, now and then one down: each a crafted thing of its own (craft-goods.js).
      const n = Math.max(1, Math.round(w / .5));
      for (let j = 0; j < n; j++) {
        const what = (r() < .04 ? 1 : 0) + (j === n - 1 ? 2 : 0), X = (j - (n - 1) / 2) * .5;
        put('seat', .5, .5, 1, r, (x, y, z, ...rest) => box(X + x, y, z, ...rest), what);
      }
      break;
    }
    case 'ropes': {   // posts and a rope to queue along
      const n = Math.max(1, Math.round(w / 1.5)), p = (w - .3) / n;
      for (let j = 0; j <= n; j++) {
        const x = -w / 2 + .15 + j * p;
        rod(x, .015, 0, .32, .03, brass); rod(x, .48, 0, .045, .94, brass); rod(x, .96, 0, .075, .05, brass);
        if (j < n) for (let k = 0; k < 5; k++) {
          const u = (k + .5) / 5, sag = .27 * (1 - (2 * u - 1) ** 2), slope = Math.atan(1.08 * (2 * u - 1) / p);
          rod(x + u * p, .88 - sag, 0, .045, p / 5 / Math.cos(slope) + .02, 0x611d22, PI / 2 - slope, PI / 2);
        }
      }
      break;
    }
    case 'balustrade':
      box(0, h * .5, d / 2 - .1, w, h - .16, .014, 0x9db3b4, 5);
      box(0, .04, d / 2 - .1, w, .1, .09, 0x6d6e6c, METAL);
      box(0, h - .02, d / 2 - .1, w, .05, .085, brass, METAL);
      for (let x = -w / 2; x <= w / 2 + .01; x += w / Math.max(1, Math.round(w / 1.5))) box(x, h / 2, d / 2 - .1, .035, h - .06, .05, 0x7c7d7a, METAL);
      break;
    case 'escalator': {   // 2.5 m of one, going up along +x, 1 m to every 2: a deck either side of the steps (which are cells), a pane and a handrail. h: the third step
      const t = Math.atan(.5), y0 = h + .125, L = w / Math.cos(t), k = Math.cos(t), steel = 0x7b7e7c;
      // (its middle `up` metres over the noses of the steps, `thick` high)
      const run = (up, z, wide, thick, color, mat, long = L) => box(0, y0 + up, z, wide, thick * k, long, color, mat, PI / 2, -t);
      for (const s of pair) {
        const z = s * (d / 2 - .25);
        run(-.36, z, .53, .9, steel, METAL); run(.1, z, .3, .05, 0x55585a, METAL);
        run(-.3, z + s * .27, .012, .04, 0x9ea19e, METAL); run(-.72, z + s * .27, .012, .04, 0x9ea19e, METAL);
        run(.5, z, .014, .76, 0x9db3b4, 5); run(.89, z, .05, .04, chrome, METAL); run(.935, z, .085, .06, rubber, 0, L + .01);
        for (const x of [-w / 4, w / 4]) box(x, y0 + .5 + x / 2, z, .03, .78, .035, steel, METAL);
      }
      run(-.8, 0, d + .02, .05, 0x6a6d6b, METAL);
      break;
    }
    case 'newel': {   // where its handrail turns back at the end (the stairs go on along +x). h: how high the rail is there
      const top = h - .065, R = (top - .14) / 2, y = top - R, X = -.04, steel = 0x7b7e7c;
      box(.02, .07, 0, w + .04, .14, .52, steel, METAL); box(.02, .15, 0, w, .05, .3, 0x55585a, METAL);
      rod(X, y, 0, 2 * R - .03, .03, 0x8b8f8c, PI / 2); box((w / 2 + X) / 2 + .02, y, 0, w / 2 - X + .04, 2 * R - .03, .03, 0x8b8f8c, METAL);
      box((w / 2 + X) / 2 + .02, top, 0, w / 2 - X + .05, .06, .085, rubber);
      for (let k = 0; k < 11; k++) { const a = PI / 2 + (k + .5) * PI / 11; box(X + R * Math.cos(a), y + R * Math.sin(a), 0, .085, .06, PI * R / 11 + .03, rubber, 0, PI / 2, -Math.atan2(Math.cos(a), -Math.sin(a))); }
      break;
    }
    case 'fountain': {   // three dishes on a stem and what people threw in, dry
      const stone = 0xa89f8e, rim = 0x8d8474;
      // a bowl, turned: narrow under, a rounded belly, a rolled lip, and the water line inside it
      const dish = (y, D) => {
        const t = D * .06, ring = (at, k, thick, c) => box(0, at, 0, D * k, thick, D * k, c, 0, 0, 0, true);
        for (const [a, k] of [[-1.62, .3], [-1.25, .52], [-.88, .7], [-.5, .84], [-.12, .93]]) ring(y + a * t, k, t * .42, rim);
        ring(y + t * .16, 1, t * .36, stone); ring(y + t * .42, .97, t * .2, stone);
        ring(y + t * .53, .9, .008, 0x5b574c); ring(y + t * .54, .62, .01, 0x484a40);
      };
      for (const [y, D, t] of [[.09, 1.7, .18], [.23, 1.42, .12], [.33, 1.12, .1]]) box(0, y, 0, D, t, D, rim, 0, 0, 0, true);
      for (const [y, D, t, c] of [[.45, .62, .18, stone], [.62, .44, .22, stone], [.82, .52, .22, stone], [h + .2, .5, .16, stone], [h + .42, .3, .34, stone], [h + .72, .36, .3, stone], [h + 1.1, .28, .2, stone], [h + 1.35, .2, .4, stone], [h + 1.6, .26, .16, stone]]) box(0, y, 0, D, t, D, c, 0, 0, 0, true);
      dish(h, w); dish(h + .95, w * .62); dish(h + 1.75, w * .34);
      rod(0, h + 1.95, 0, .09, .4, brass); for (const [y, D] of [[2.16, .13], [2.22, .2], [2.28, .23], [2.34, .2], [2.4, .13], [2.47, .05]]) rod(0, h + y, 0, D, .065, brass);
      for (let k = 0; k < 90; k++) { const a = r.range(0, 2 * PI), R = w / 2 + .1 + 1.75 * r() ** 1.4; rod(Math.cos(a) * R, .006, Math.sin(a) * R, .034, .008, r.pick([0xa9793c, 0x9a9a94, 0x8a5a30])); }
      break;
    }
    case 'banner': {   // long cloths hung in a shaft for a season, with nothing printed on them
      const c = r.pick([0x7d2f2a, 0x9a8f78, 0x2c5552, 0x8a6a2f]), n = Math.round(h / 1.6);
      for (let k = 0; k < n; k++) box(0, (k + .5) * h / n, .02 * Math.sin(k * 1.7), w - .1, h / n + .02, .02, c, 0, 0, .012 * Math.cos(k * 1.7));
      box(0, h, 0, w, .05, .05, ink, METAL); box(0, .02, 0, w - .06, .05, .05, ink, METAL);
      for (const s of pair) rod(s * w * .4, h + 1.5, 0, .012, 3, ink);
      break;
    }
    case 'services': {   // what runs along under the ceiling of a corridor nobody was meant to see (h: its height)
      box(-w * .27, h - .3, 0, .46, .34, d, 0x8e918e, METAL);
      for (const z of [-d / 2 + .02, d / 2 - .02]) box(-w * .27, h - .3, z, .52, .4, .03, 0x7b7e7b, METAL);
      for (let j = 0; j < 3; j++) rod(w * .12 + j * .15, h - .2 - j * .02, 0, [.1, .07, .05][j], d, [0x8a3128, 0x9a9c98, 0x5d6b52][j], PI / 2);
      box(w * .2, h - .3, 0, .62, .035, .045, ink, METAL);
      for (const x of [-w * .27 - .24, -w * .27 + .24, w * .2 - .29, w * .2 + .29]) rod(x, h - .15, 0, .014, .3, ink);
      break;
    }
    case 'pipes0': case 'pipes1': case 'pipes2': case 'pipes3': {   // two pipes and a conduit along a wall (its back), under a ceiling 2.8 m up; 1, 2: they turn up into it at the start, at the end of the run
      const ends = +name[5];
      for (const [z, y, D, c] of [[-.13, 2.6, .11, 0x8d918c], [.03, 2.63, .065, 0x7c4a3a], [.12, 2.67, .03, 0xb5b7b3]]) {
        rod(((ends & 1) - (ends >> 1)) * .125, y, z, D, w - ((ends & 1) + (ends >> 1)) * .25, c, PI / 2, PI / 2);
        for (const [bit, s] of [[1, -1], [2, 1]]) if (ends & bit) { const x = s * (w / 2 - .25); rod(x, (y + 2.82) / 2, z, D, 2.82 - y + D, c); rod(x, 2.785, z, D + .06, .03 - D * .02, ink); }
      }
      for (let x = -w / 2 + .5; x < w / 2; x += 1) { box(x, 2.71, -.02, .04, .03, .4, ink, METAL); for (const z of [-.21, .17]) rod(x, 2.76, z, .012, .1, ink); }
      rod(0, 2.6, -.13, .15, .06, 0x6f736f, PI / 2, PI / 2);
      break;
    }
    case 'rollcage': {
      for (const a of pair) for (const b of pair) { rod(a * (w / 2 - .06), h / 2 + .06, b * (d / 2 - .06), .03, h - .14); rod(a * (w / 2 - .1), .06, b * (d / 2 - .1), .11, .035, rubber, 0, 0); }
      box(0, .16, 0, w - .1, .04, d - .1, 0x7d7f7c, METAL);
      for (const y of [.5, .95, 1.4]) { for (const s of pair) box(s * (w / 2 - .06), y, 0, .016, .016, d - .12, chrome, METAL); box(0, y, .06 - d / 2, w - .12, .016, .016, chrome, METAL); }
      for (let k = 1; k < 6; k++) { rod((k / 6 - .5) * (w - .12), h / 2 + .08, .06 - d / 2, .012, h - .2); if (k < 4) for (const s of pair) rod(s * (w / 2 - .06), h / 2 + .08, (k / 4 - .5) * (d - .12), .012, h - .2); }
      if (r() < .5) { box(r.range(-.05, .05), .4, 0, w * .6, .42, d * .6, 0xa67d55, 0, r.range(-.2, .2)); if (r() < .5) box(0, .74, 0, w * .5, .26, d * .5, 0xb48b62, 0, r.range(-.3, .3)); }
      break;
    }
    case 'dockedge':   // rubber to back a lorry onto
      box(0, -.03, d / 2 - .02, w, .1, .06, 0x5d5f5e, METAL);
      for (const s of pair) box(s * (w / 2 - .5), -.42, d / 2 + .05, .3, .6, .14, rubber);
      break;
    case 'trailer': {   // the outside of one (its box is cells): corners, a skirt, wheels that go nowhere. h: up to its roof, d: its length
      const hull = 0x9ea09b, y0 = 1.02;
      for (const a of pair) { for (const b of pair) box(a * w / 2, (h + y0) / 2, b * d / 2, .09, h - y0, .09, hull, METAL); box(a * w / 2, h - .03, 0, .1, .1, d, hull, METAL); box(a * w / 2, y0 + .02, 0, .1, .14, d, 0x6f716e, METAL); }
      box(0, y0 / 2 + .02, d / 2 + .012, w - .04, y0 - .1, .02, rubber); box(0, h - .03, d / 2, w, .1, .1, hull, METAL); box(0, y0 + .02, d / 2, w, .14, .1, 0x6f716e, METAL);
      for (const s of pair) {
        box(s * (w / 2 + .012), y0 / 2 + .02, 0, .02, y0 - .1, d - .04, rubber);
        for (const z of [-d * .3, -d * .3 + 1.05]) { box(s * (w / 2 + .06), .46, z, .92, .2, .92, 0x1d1e20, 0, PI / 2, PI / 2, true); box(s * (w / 2 + .15), .46, z, .5, .05, .5, 0x8b8d8a, METAL, PI / 2, PI / 2, true); box(s * (w / 2 + .17), .46, z, .34, .04, .34, 0x4a4c4b, METAL, PI / 2, PI / 2, true); box(s * (w / 2 + .19), .46, z, .15, .08, .15, 0x9a9c98, METAL, PI / 2, PI / 2, true); }
        box(s * (w / 2 - .25), .8, d / 2 + .04, .26, .11, .04, 0x7d1f1a);
        for (const y of [.42, .68]) box(s * (w / 2 + .05), y, d * .1, .035, .09, d * .34, 0x8b8d8a, METAL);   // the rail that keeps bicycles out
        box(s * (w / 2 + .05), .4, -d * .3 - .56, .3, .6, .03, rubber);
        for (let z = -d / 2 + .5; z < d / 2; z += 2.4) box(s * (w / 2 + .055), y0 + .02, z, .012, .05, .11, 0xb0702a);
      }
      for (let z = -d / 2 + .8; z < d / 2; z += .8) for (const s of pair) box(s * (w / 2 + .008), (h + y0) / 2, z, .012, h - y0 - .1, .03, 0x868883, METAL);
      break;
    }
    // ---------------------------------------------------------------- the sports centre
    case 'scoreboard': {
      for (const s of pair) { box(s * (w / 2 - .3), .55, 0, .06, 1.1, .06, 0x3a3d3f, METAL); box(s * (w / 2 - .3), .03, 0, .08, .06, d - .04, 0x3a3d3f, METAL); }
      const y = h - .52;
      box(0, y, 0, w - .05, .98, .13, 0x14171a); box(0, y + .5, 0, w - .02, .035, .16, 0x5b6062, METAL); box(0, y - .5, 0, w - .02, .035, .16, 0x5b6062, METAL);
      // (its digits are out, all but a stroke or two)
      for (const X of [-.36, -.22, .22, .36]) for (let q = 0; q < 7; q++) {
        const v = [0, 1, 2][q % 3] - 1, up = q < 4, lit = r() < .035, c = lit ? 0xff3a1c : 0x35201d, x = X * w;
        if (up) box(x + (q & 1 ? .1 : -.1), y + .06 + (q & 2 ? .11 : -.11), .068, .028, .19, .008, c, lit ? OPAL : 0);
        else box(x, y + .06 + v * .22, .068, .17, .028, .008, c, lit ? OPAL : 0);
      }
      for (const v of pair) box(0, y + .06 + v * .09, .068, .035, .035, .008, 0x35201d);
      for (let k = 0; k < 5; k++) box((k - 2) * .14, y - .32, .068, .05, .05, .008, 0x2c2f22);
      break;
    }
    // small things, only ever loose
    case 'chairs': {   // moulded seats in a row on one beam
      const n = Math.round(w / .5), c = r.pick([0xb4612a, 0x3d6a70, 0xb09a3c, 0x7a3230]);
      rod(0, .34, -.02, .05, w - .1, 0x54585a, PI / 2, PI / 2);
      for (const s of pair) { rod(s * (w / 2 - .4), .18, -.02, .05, .34, 0x54585a); box(s * (w / 2 - .4), .02, 0, .06, .03, d - .06, 0x54585a, METAL); }
      for (let k = 0; k < n; k++) { const x = (k - (n - 1) / 2) * .5; if (r() < .06) continue; box(x, .42, .04, .44, .045, .4, c, 0, 0, -.05); box(x, .66, -.19, .43, .42, .04, c, 0, 0, -.2); box(x, .46, -.155, .43, .1, .05, c, 0, 0, -.7); }
      break;
    }
    case 'shoes': {   // hired out by the hour, two colours to a shoe, a size to a hole; and only ever the left one
      const n = Math.round(w / .25), m = 5, ch = (h - .08) / m, c = r.pick([[0x9c3230, 0x2f4f86], [0x2f5a46, 0xb7a27a], [0x8f8a7c, 0x9c3230]]);
      box(0, h / 2, -d / 2 + .02, w, h, .02, 0xb7a57e, WOOD);
      for (let k = 0; k <= n; k++) box(-w / 2 + .01 + k * (w - .02) / n, h / 2, 0, .016, h, d - .06, 0xb7a57e, WOOD);
      for (let k = 0; k <= m; k++) box(0, .04 + k * ch, 0, w, .018, d - .06, 0xb7a57e, WOOD);
      for (let a = 0; a < n; a++) for (let b = 0; b < m; b++) if (r() < .84) {
        const x = -w / 2 + (a + .5) * w / n, y = .05 + b * ch;
        box(x, y + .012, .04, .085, .018, .27, 0xd9d3c0); box(x, y + .05, .1, .08, .06, .14, c[0], FABRIC); box(x, y + .065, -.03, .078, .09, .13, c[1], FABRIC);
      }
      break;
    }
    case 'ballreturn': {   // it comes up out of the floor under the hood, and waits in the ring
      const c = r.pick([0x7c3a2c, 0x35505c, 0xa8a698]);
      box(0, .16, 0, w - .22, .3, d - .1, 0x2b2e31, METAL);
      box(0, .36, d / 2 - .5, w - .06, .5, .8, c); rod(0, .6, d / 2 - .5, w - .07, .8, c, PI / 2); box(0, .5, d / 2 - .1, w - .16, .26, .02, 0x0c0d0e);
      for (const s of pair) { rod(s * .17, .5, -.35, .035, 1.5, chrome, PI / 2); rod(s * .09, .38, -.35, .03, 1.5, chrome, PI / 2); }
      rod(0, .5, -d / 2 + .12, .035, .34, chrome, PI / 2, PI / 2);
      for (let z = -d / 2 + .28; z < d / 2 - 1; z += .23) if (r() < .6) ball(BALLS[5], 0, .52, z, r.pick([0x24283a, 0x4a1c22, 0x1d3a2c, 0x15161a, 0x5a3a12]));
      break;
    }
    case 'scores': {   // two sets side by side, hung from the ceiling (y = 0), their backs to the pins; they are off
      for (const s of pair) {
        const x = s * .62, y = -h + .36;
        for (const t of pair) rod(x + t * .3, y / 2 + .16, .05, .03, -y - .3, 0x3a3d40);
        box(x, y, .08, .92, .66, .3, 0x2a2c30); box(x, y, .26, .62, .46, .16, 0x232528); box(x, y, -.075, .84, .6, .02, 0x191b1e);
        box(x, y + .01, -.088, .7, .5, .012, 0x20292a, METAL);
      }
      break;
    }
    case 'football': case 'basketball': case 'tennis': case 'volleyball': case 'medicine': case 'bowling':
      ball(BALLS.find((b) => b[0] === name), 0, h / 2, 0); break;
    // ---- the playground
    case 'net':   // laced from post to post, and from a deck to the beam over it (the tubes: arch-frame.js)
      box(0, h / 2, 0, w - .12, h, .006, 0x2b2d33, NET);
      break;
    case 'pegs': {   // a bench for people a metre high, a board of pegs over it at their height, and what was forgotten
      const paint = r.pick([0xb8502e, 0x2f6494, 0xc29a35, 0x4c7f4a]), n = Math.round(w / .22);
      box(0, h - .025, .02, w - .02, .05, d - .06, oak, WOOD);
      for (let x = -w / 2 + .2; x < w / 2; x += (w - .4) / 2) box(x, (h - .05) / 2, .03, .05, h - .05, d - .16, paint, METAL);
      box(0, .72, -d / 2 + .02, w - .02, .11, .03, paint);
      for (let k = 0; k < n; k++) {
        const x = (k + .5) / n * (w - .1) - w / 2 + .05, q = r();
        rod(x, .71, -d / 2 + .075, .018, .08, 0xd9d3c4, PI / 2 - .25);
        box(x, .79, -d / 2 + .036, .07, .05, .006, paper);   // a picture for each, instead of a name
        box(x, .79, -d / 2 + .04, .032, .03, .004, [0xb0392c, 0x356a9c, 0xc79a2e, 0x4a8050][k % 4], 0, 0, 0);
        if (q < .09) {   // a coat, very small
          const c = r.pick([0xa33a30, 0x2c4f7c, 0x5d3f66, 0xb98a2c]);
          box(x, .55, -d / 2 + .1, .2, .3, .09, c, FABRIC); for (const s of pair) box(x + s * .115, .56, -d / 2 + .1, .06, .26, .07, c, FABRIC, 0, .06 * s);
          box(x, .705, -d / 2 + .09, .13, .07, .08, c, FABRIC);
        } else if (q < .13) { const c = r.pick([0x356a9c, 0xb0392c, 0x3b7f73]); box(x, .56, -d / 2 + .1, .2, .22, .08, c, FABRIC); box(x, .6, -d / 2 + .15, .15, .1, .04, 0xd8c04a, FABRIC); }   // a bag
      }
      break;
    }
    case 'cubbies': {   // pigeonholes for shoes, nearly all of them empty
      const n = Math.round(w / .33), m = 3, cell = (w - .02) / n, ch = (h - .06) / m;
      box(0, h / 2, -d / 2 + .02, w - .01, h, .02, oak, WOOD);
      for (let k = 0; k <= n; k++) box(-w / 2 + .012 + k * (w - .024) / n, h / 2, 0, .022, h, d - .06, oak, WOOD);
      for (let k = 0; k <= m; k++) box(0, .03 + k * ch, 0, w - .01, .022, d - .06, oak, WOOD);
      for (let a = 0; a < n; a++) for (let b = 0; b < m; b++) if (r() < .12) {
        const c = r.pick([0xa83a30, 0x2d5c9a, 0xd0a030, 0xe0ded6]);
        for (const s of pair) { const x = -w / 2 + (a + .5) * cell + s * .05; box(x, .03 + b * ch + .035, .06, .055, .045, .15, c, FABRIC); box(x, .03 + b * ch + .065, .015, .05, .05, .07, c, FABRIC); }
      }
      break;
    }
    case 'laid': {   // a table at the height of a knee, with its places set, and benches down both sides
      const cloth2 = r.pick([0xe4ded0, 0xb8463a, 0x3f73a0, 0xd3ad45]), n = Math.floor((w - .3) / .5), gone = r() < .2;
      box(0, h - .02, 0, w - .04, .03, d * .62, 0xd9d4c6); box(0, h - .002, 0, w + .02, .012, d * .66, cloth2);
      for (const s of pair) { box(0, h - .07, s * d * .33, w + .02, .13, .008, cloth2); for (const t of pair) rod(t * (w / 2 - .25), (h - .04) / 2, s * d * .2, .035, h - .04); }
      for (const s of pair) { box(0, .27, s * (d / 2 - .1), w - .3, .04, .19, r.pick([0xb8502e, 0x2f6494, 0xc29a35])); for (const t of pair) rod(t * (w / 2 - .4), .125, s * (d / 2 - .1), .03, .25); }
      if (gone) break;
      const hat = [0xb0392c, 0x356a9c, 0xc79a2e, 0x4a8050];
      for (let k = 0; k < n; k++) for (const s of pair) {
        const x = (k + .5 - n / 2) * .5, z = s * d * .19;
        rod(x, h + .01, z, .18, .008, 0xeeeae0); rod(x, h + .014, z, .12, .006, hat[(k + (s > 0 ? 1 : 0)) % 4]);
        rod(x + .13, h + .045, z - s * .07, .06, .08, hat[(k + 2) % 4]);
        if (r() < .55) for (let q = 0; q < 5; q++) rod(x - .02, h + .035 + q * .03, z, .1 * (1 - q / 5) + .012, .031, hat[(k + q % 2) % 4]);   // a paper hat
      }
      if (r() < .7) {   // the cake, and nobody has cut it
        const x = (r.int(0, 1) - .5) * .5;
        rod(x, h + .02, 0, .36, .02, 0xd9d4c6); rod(x, h + .07, 0, .28, .09, 0xe9dccb); rod(x, h + .12, 0, .285, .018, 0xd98c94);
        for (let q = 0; q < 7; q++) { const a = q / 7 * 2 * PI; rod(x + .1 * Math.cos(a), h + .155, .1 * Math.sin(a), .009, .06, hat[q % 4]); }
      }
      break;
    }
    case 'rocker': {   // something to ride, on a spring
      const c = r.pick([0xa8362a, 0x2c5a92, 0xb58a26, 0x3f7a45]), dark = 0x26282b, lean = r.range(-.05, .05), X = w * .5;
      rod(0, .012, 0, .36, .024, 0x55585a); for (let k = 0; k < 4; k++) rod(.14 * Math.cos(k * PI / 2 + .8), .03, .14 * Math.sin(k * PI / 2 + .8), .03, .02, chrome);
      for (let k = 0; k < 9; k++) rod(lean * .02 * k, .045 + k * .028, 0, .17 - .004 * k, .017, 0x33363a, k & 1 ? .07 : -.07);
      box(0, .305, 0, .3, .025, .2, 0x55585a, METAL);
      // two flat sides cut to the shape of an animal, and what holds them apart
      for (const s of pair) {
        const z = s * .105;
        box(-X * .02, .42, z, X * 1.0, .2, .028, c); box(-X * .5, .47, z, X * .3, .13, .028, c, 0, 0, 0); rod(-X * .62, .47, z, .13, .028, c, PI / 2);
        box(X * .43, .53, z, X * .28, .3, .028, c); rod(X * .5, .68, z, .21, .028, c, PI / 2); box(X * .68, .65, z, X * .3, .1, .028, c); rod(X * .82, .65, z, .1, .028, c, PI / 2);
        rod(X * .52, .7, z + s * .016, .045, .006, 0xf0eee6, PI / 2); rod(X * .53, .7, z + s * .019, .022, .006, dark, PI / 2);
        rod(X * .36, .8, z, .07, .028, c, PI / 2);
        for (const x of [-.3, .02, .3]) rod(x * w, .4, z + s * .016, .022, .008, chrome, PI / 2);
      }
      box(-X * .12, .53, 0, X * .62, .045, .25, dark, FABRIC); box(-X * .44, .6, 0, .035, .16, .23, dark, FABRIC, 0, 0);
      rod(X * .3, .64, 0, .026, .36, chrome, PI / 2); for (const s of pair) rod(X * .3, .64, s * .16, .036, .09, rubber, PI / 2);
      rod(X * .12, .36, 0, .024, .4, chrome, PI / 2);
      break;
    }
    case 'shapes': {   // foam: a wedge, a cylinder, a cube, put away by nobody
      const c = r.shuffle([0xa8362a, 0x2c5a92, 0xc39a30, 0x3f7a45, 0xb85a26]);
      box(-w * .27, .2, 0, w * .42, .4, d * .8, c[0], FABRIC); box(w * .22, .15, -.05, w * .44, .3, d * .55, c[1], FABRIC, .12);
      box(w * .2, .45, -.05, .3, .3, .3, c[2], FABRIC, .5); box(-w * .27, .5, .05, .24, .52, .24, c[3], 0, .3, PI / 2, true);
      break;
    }
    case 'inflated': {   // the ring of a paddling pool, blown up. h: the radius of the pool
      const c = r.pick([0x2c6fa0, 0xc79a2e, 0xb0392c, 0x4a8a5a, 0xd8d4c6]), c2 = r.pick([0xe6e1d3, 0xe6e1d3, c]), n = Math.max(14, Math.round(h * 9)), R = h + .04;
      for (let k = 0; k < n; k++) {
        const a = (k + .5) / n * 2 * PI, L = 2 * Math.tan(PI / n), at = (q, y, wide, tall, col) => box(q * Math.cos(a), y, q * Math.sin(a), wide, L * (q + wide * .35), tall, col, 0, -a, PI / 2, true);
        at(R, .11, .62, .34, c); at(R - .04, .29, .34, .2, k % 4 < 2 ? c2 : c);
      }
      box((R + .2) * Math.cos(1), .27, (R + .2) * Math.sin(1), .045, .06, .045, 0xe6e1d3, 0, 0, .3, true);   // (where it was blown up)
      break;
    }
    case 'trough': {   // a basin for washing your hands in, and its taps, at the height of a chair
      box(0, h - .09, 0, w - .02, .18, d - .04, 0xdcdcd4); box(0, h - .005, .02, w - .12, .014, d - .16, 0x8f9896);
      for (let x = -w / 2 + .25; x < w / 2; x += .5) { rod(x, h + .07, -d / 2 + .09, .02, .15); rod(x, h + .14, -d / 2 + .13, .018, .1, chrome, PI / 2); box(x, h + .55, -d / 2 + .012, .32, .4, .012, 0xb9c6c8, METAL); }
      for (const s of pair) box(s * (w / 2 - .2), (h - .18) / 2, 0, .07, h - .18, .1, 0xc9c8bf);
      break;
    }
    case 'toadstool': {
      const c = r.pick([0xa8362a, 0xb85a26, 0x2c5a92]);
      rod(0, h * .35, 0, .34, h * .7, 0xd9d3c4);
      const cap = (t) => Math.sqrt(1 - t * t) * w * .92;
      box(0, h * .65, 0, w * .84, h * .03, w * .84, 0xb9b2a2, 0, 0, 0, true);
      for (let k = 0; k < 9; k++) { const t = k / 9; box(0, h * .68 + t * h * .3, 0, cap(t), h * .036, cap(t), c, 0, 0, 0, true); }
      box(0, h * .985, 0, .13, .02, .13, 0xe6e1d3, 0, 0, 0, true);
      for (let k = 0; k < 6; k++) { const a = k * 2 * PI / 6 + .4, t = k & 1 ? .5 : .68, R = cap(t) / 2 - .012; box(R * Math.cos(a), h * .69 + t * h * .3, R * Math.sin(a), .1, .024, .1, 0xe6e1d3, 0, PI / 2 - a, .62, true); }
      break;
    }
    case 'tower': {   // building blocks, one on another, not straight
      const c = [0xa8362a, 0x2c5a92, 0xc39a30, 0x3f7a45];
      let y = 0;
      for (let k = 0; y < h - .2; k++) { const s = r.range(.3, .42) * (1 - k * .06); box(r.range(-.05, .05), y + s / 2, r.range(-.05, .05), s * r.pick([1, 1, 1.7]), s, s, c[(k + (w * 7 | 0)) % 4], WOOD, r.range(-.5, .5)); y += s; }
      for (let k = 0; k < 3; k++) { const a = r.range(0, 6); box(.36 * Math.cos(a), .13, .36 * Math.sin(a), .26, .26, .26, c[k], WOOD, a); }
      break;
    }
  }
}
