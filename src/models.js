// Parametric assemblies in metres. Origin at the centre of the footprint on the floor,
// +z faces the room. Both the worker and the optional Sculta studio use these recipes.
// emit(x,y,z, width,height,depth, sRGB, finish, yaw,pitch, round): round true is a cylinder, 2 a ball
// (finish 20 and up: how its panels are drawn, materials.js)
const WOOD = 1, METAL = 2, FABRIC = 3, OPAL = 4, NET = 9;
const ink = 0x242729, rubber = 0x141519, chrome = 0xb7bbb8, enamel = 0xd4cfc0;
const oak = 0x956844, walnut = 0x634331, brass = 0xb29862, paper = 0xe6dfc9;
const pair = [-1, 1], PI = Math.PI;

// name, how wide, finish, colour
export const BALLS = [['football', .22, 20, 0xe4e2da], ['basketball', .24, 21, 0xb35a26], ['tennis', .066, 22, 0xc6d63c], ['volleyball', .21, 23, 0xd9d2b4],
  ['medicine', .3, 24, 0x6b4a34], ['bowling', .216, 25, 0x24283a]];

export function model(name, w, d, h, r, box) {
  const rod = (x, y, z, diameter, length, color = chrome, pitch = 0, yaw = 0) =>
    box(x, y, z, diameter, length, diameter, color, METAL, yaw, pitch, true);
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
  // a weight plate, its axis along x
  const disc = (x, y, z, D, thick, color = r.pick([0x1b1c1e, 0x1b1c1e, 0x232527, 0x9c2e28, 0x27508c])) => {
    box(x, y, z, D, thick, D, color, 0, PI / 2, PI / 2, true); box(x, y, z, D * .78, thick * 1.08, D * .78, 0x2a2c2f, METAL, PI / 2, PI / 2, true); rod(x, y, z, .06, thick * 1.2, chrome, PI / 2, PI / 2);
  };
  const barbell = (x, y, z, length, plates) => {
    rod(x, y, z, .028, length, chrome, PI / 2, PI / 2);
    for (const s of pair) {
      rod(x + s * (length / 2 - .14), y, z, .05, .28, chrome, PI / 2, PI / 2);
      for (let k = 0; k < plates; k++) disc(x + s * (length / 2 - .235 + k * .05), y, z, k > 1 ? .23 : .42, .044);
    }
  };
  const dumbbell = (x, y, z, k, a) => {
    rod(x, y, z, .03 * k, .15 * k, chrome, PI / 2, a);
    for (const s of pair) box(x + s * Math.sin(a) * .1 * k, y, z + s * Math.cos(a) * .1 * k, .12 * k, .07 * k, .12 * k, 0x1b1c1e, 0, a, PI / 2, true);
  };
  // a stack of weights, with a pin in it
  const stack = (x, z, width, n) => {
    for (let k = 0; k < n; k++) box(x, .13 + k * .054, z, width, .049, .1, 0x202224, METAL);
    rod(x, .13 + r.int(1, n - 1) * .054, z + .06, .014, .05, 0xd8b030, PI / 2);
    for (const s of pair) rod(x + s * width * .32, h / 2, z, .016, h - .2);
  };
  switch (name) {
    case 'radio': {
      const plastic = r.pick([ink, 0x585552, 0x42494e]);
      box(0, .103, 0, .44, .195, .133, plastic);
      for (const s of pair) {
        rod(s * .131, .095, .067, .15, .023, chrome, PI / 2);
        rod(s * .131, .095, .076, .132, .017, rubber, PI / 2);
        rod(s * .131, .095, .084, .048, .008, ink, PI / 2);
        box(s * .151, .228, 0, .018, .08, .021, ink);
        box(s * .148, .006, 0, .112, .012, .104, rubber);
      }
      box(0, .262, 0, .32, .022, .021, ink);
      box(0, .074, .071, .113, .08, .02, chrome, METAL);
      box(0, .074, .082, .079, .033, .012, rubber);
      for (const s of pair) rod(s * .021, .074, .088, .014, .005, enamel, PI / 2);
      box(0, .15, .068, .114, .041, .018, rubber);
      box(.014, .15, .078, .004, .031, .005, 0xa64032);
      for (let j = -2; j <= 2; j++) box(.022 * j, .203, .018, .019, .016, .05, j === -2 ? 0x963c2b : chrome);
      break;
    }
    case 'suitcase': {
      const hide = r.pick([0x894a30, 0x695748, 0x43504a, 0x573b33]);
      box(0, .213, 0, w - .01, .415, d - .01, hide);
      box(0, .213, d / 4, w - .005, .42, d / 4, walnut);
      box(0, .213, d * .41, w - .012, .415, d * .15, hide);
      for (const s of pair) {
        const x = s * w * .3;
        box(x, .213, 0, .044, .426, d, walnut);
        box(x, .324, d / 2, .05, .049, .018, brass, METAL);
        box(x, .324, d / 2 + .009, .032, .027, .005, walnut);
        box(s * .069, .439, .017, .024, .062, .033, brass, METAL);
        box(s * .132, .426, .031, .05, .016, .086, brass, METAL);
      }
      box(0, .471, .017, .17, .029, .032, ink);
      break;
    }
    case 'flask':
      rod(0, .128, 0, .116, .249, r.pick([0x395344, 0x814636, 0x47576b]));
      for (const y of [.013, .244]) rod(0, y, 0, .122, .026);
      rod(0, .286, 0, .104, .072, enamel);
      rod(0, .262, 0, .107, .009, ink);
      break;
    case 'phone': {
      const plastic = r.pick([enamel, 0x969184, 0x647470]);
      box(0, .024, 0, .227, .048, .209, rubber);
      box(0, .051, 0, .219, .04, .2, plastic, 0, 0, .21);
      box(-.07, .125, 0, .056, .045, .241, plastic, 0, 0, .21);
      for (const s of pair) box(-.07, .102 - s * .019, s * .088, .076, .074, .063, plastic, 0, 0, .21);
      box(.041, .068, .02, .098, .016, .118, ink, 0, 0, .21);
      for (let i = 0; i < 4; i++) for (let j = -1; j <= 1; j++)
        box(.041 + .03 * j, .089 - .006 * i, -.022 + .028 * i, .024, .014, .021, paper, 0, 0, .21);
      box(.041, .085, -.063, .095, .008, .027, paper, 0, 0, .21);
      break;
    }
    case 'fan': {
      const plastic = r.pick([enamel, 0x8fa09a, 0xa99e85]);
      rod(0, .019, 0, .228, .038, plastic);
      box(0, .15, -.034, .044, .24, .06, plastic);
      for (let j = -1; j <= 1; j++) box(j * .029, .04, .054, .023, .017, .032, j ? paper : ink);
      rod(0, .298, -.039, .124, .133, plastic, PI / 2);
      rod(0, .298, .042, .334, .06, chrome, PI / 2);
      rod(0, .298, .07, .302, .01, ink, PI / 2);
      // Three broad vanes behind a radial wire guard.
      for (let j = 0; j < 3; j++) {
        const a = 2 * PI * j / 3;
        rod(.083 * Math.sin(a), .298 + .083 * Math.cos(a), .076, .125, .006, 0x537477, PI / 2);
      }
      for (let j = 0; j < 13; j++) rod(0, .298, .08, .005, .319, chrome, j * PI / 13, PI / 2);
      rod(0, .298, .083, .09, .033, plastic, PI / 2);
      break;
    }
    case 'desk': {
      box(0, .765, 0, w - .03, .07, d - .03, wood, WOOD);
      box(0, .48, -.36, w - .25, .52, .045, walnut, WOOD);
      box(.63, .37, 0, .5, .74, .82, walnut, WOOD);
      drawers(.63, .42, .5, 3, .74, wood, WOOD);
      for (const s of pair) box(-.86, .37, s * .36, .053, .74, .053, ink, METAL);
      // A yellowed CRT, the shadow under its bezel and a sloped keyboard.
      box(-.28, .85, -.13, .52, .1, .49, enamel);
      box(-.28, 1.1, -.21, .41, .37, .44, 0xa39c8a);
      box(-.28, 1.12, .02, .55, .46, .14, enamel);
      box(-.28, 1.14, .093, .462, .346, .017, 0x514f47);
      box(-.28, 1.14, .103, .43, .32, .018, 0x192122, METAL);
      for (let j = 0; j < 7; j++) box(-.427 + j * .018, .927, .093, .008, .029, .008, ink);
      for (let i = 0; i < 4; i++) rod(-.1 - i * .025, .924, .094, .015, .014, ink, PI / 2);
      const angle = r.range(-.09, .09);
      box(-.29, .827, .311, .59, .044, .192, enamel, 0, angle, .075);
      for (const s of pair) box(-.29 + s * .23 * Math.cos(angle) - .07 * Math.sin(angle), .808,
        .241 - s * .23 * Math.sin(angle), .055, .018, .024, rubber, 0, angle);
      for (let i = 0; i < 5; i++) for (let j = 0; j < 17; j++) {
        if (i === 4 && j > 3 && j < 10) continue;
        const space = i === 4 && j === 3;
        const x = (j - 8) * .032 + (space ? .096 : 0), z = (i - 2) * .032;
        box(-.29 + x * Math.cos(angle) + z * Math.sin(angle), .855 - z * .075,
          .313 + z * Math.cos(angle) - x * Math.sin(angle), space ? .219 : .028,
          .02, .026, j === 0 || j === 16 ? 0x89887a : 0xbeb9a8, 0, angle, .075);
      }
      box(.135, .819, .285, .074, .04, .12, enamel);
      for (const s of pair) box(.017 * s + .135, .839, .252, .031, .009, .048, 0xbeb9a8);
      for (let i = 0; i < 3; i++) box(.58, .815 + i * .031, .04, .27, .032, .34, i === 1 ? walnut : paper, 0, r.range(-.21, .21));
      break;
    }
    case 'doorframe': {   // (an opening `w` wide in a wall that does not come up to its head)
      const trim = 0x755a3c;
      for (const s of pair) box(s * (w / 2 + .024), h / 2, 0, .075, h, .13, trim, WOOD);
      box(0, h + .036, 0, w + .15, .075, .15, trim, WOOD);
      break;
    }
    case 'chair': {
      rod(0, .245, 0, .07, .38, ink);
      rod(0, .15, 0, .093, .17, rubber);
      for (let i = 0; i < 5; i++) {
        const a = i * 2 * PI / 5, s = Math.sin(a), c = Math.cos(a);
        rod(s * .16, .103, c * .16, .05, .32, ink, PI / 2 + .12, a);
        rod(s * .3, .082, c * .3, .041, .063, ink);
        rod(s * .3, .045, c * .3, .09, .052, rubber, PI / 2, a + PI / 2);
      }
      box(0, .42, 0, .49, .067, .46, ink);
      box(0, .475, 0, .52, .1, .49, cloth, FABRIC);
      box(0, .394, 0, .575, .038, .093, ink, METAL);
      box(0, .399, -.214, .083, .041, .122, ink, METAL);
      box(0, .59, -.272, .08, .42, .034, ink, METAL, 0, -.14);
      box(0, .76, -.26, .49, .32, .095, cloth, FABRIC, 0, -.16);
      for (const s of pair) {
        box(s * .27, .518, 0, .038, .276, .07, ink);
        box(s * .27, .66, 0, .065, .04, .32, rubber);
      }
      break;
    }
    case 'files': {
      const n = Math.round(w / .5), col = r.pick([0x89887d, 0x626e68, 0xa09d8d]);
      for (let i = 0; i < n; i++) {
        const x = (i + .5) * w / n - w / 2;
        box(x, (h - .02) / 2, -.025, w / n - .006, h - .02, d - .06, 0x464a47, METAL);
        box(x, h * .49, -d / 2 + .006, w / n - .038, h - .1, .011, col, METAL);
        drawers(x, d / 2 - .05, w / n, Math.round(h / .33), h, col, METAL);
        box(x, h - .017, 0, w / n - .003, .034, d - .006, col, METAL);
        // the back: a folded edge round a sheet that has been leant on, and spots of weld
        for (const s of pair) { box(x + s * (w / n / 2 - .03), h * .49, -d / 2 + .002, .024, h - .1, .006, col, METAL); }
        box(x, .075, -d / 2 + .002, w / n - .04, .03, .006, col, METAL); box(x, h - .075, -d / 2 + .002, w / n - .04, .03, .006, col, METAL);
      }
      // the two ends, which have paint on them, and what somebody stuck there
      for (const s of pair) {
        box(s * (w / 2 - .001), h * .49, -.02, .004, h - .09, d - .1, col, METAL);
        for (const z of [-.5, .5]) box(s * (w / 2 + .001), h * .49, z * (d - .15) - .02, .005, h - .13, .012, 0x55584f, METAL);
        if (r() < .4) for (let k = r.int(1, 3); k > 0; k--) box(s * (w / 2 + .0035), h * r.range(.55, .86), r.range(-.12, .1), .002, r.range(.06, .15), r.range(.07, .11), r.pick([paper, paper, 0xb9b08c, 0x9fae9b]), 0, 0, r.range(-.08, .08));
      }
      break;
    }
    case 'cartons':
      for (const s of pair) for (let j = 0; j < (s === 1 ? 2 : 1); j++) {
        const x = s * .24, y = .205 + j * .42, a = r.range(-.062, .062);
        box(x, y, 0, .437, .41, .435, j ? 0x9b7856 : 0xb79470, 0, a);
        box(x, y + .181, 0, .45, .068, .45, 0xc3a17b, 0, a);
        for (const t of pair) box(x + t * .218 * Math.sin(a), y + .056, t * .218 * Math.cos(a),
          .145, .036, .01, walnut, 0, a);
      }
      break;
    case 'copier':
      box(0, .42, 0, .82, .84, .81, 0x807d72);
      drawers(0, .409, .79, 3, .66, enamel, 0);
      box(0, .84, 0, .96, .18, .92, enamel);
      box(0, .96, -.09, .82, .074, .63, ink, METAL);
      box(0, 1.034, -.09, .84, .095, .65, enamel);
      box(-.11, 1.117, -.1, .51, .08, .54, 0xada99d);
      box(.22, .937, .357, .32, .03, .165, ink, 0, 0, .12);
      for (let i = 0; i < 5; i++) box(.13 + i * .047, .954, .37, .032, .012, .046, i === 4 ? 0x627560 : enamel, 0, 0, .12);
      box(-.2, .932, .36, .29, .017, .121, 0x394040);
      box(0, .706, .406, .662, .072, .023, ink);
      box(0, .674, .433, .679, .019, .108, enamel);
      for (let j = 0; j < 8; j++) box(.411, .507 + j * .022, -.21, .008, .01, .225, ink);
      // the side nobody was meant to see: a plate with screws in it, slots for the heat, the lead
      box(0, .45, -.41, .7, .6, .012, 0x8f8b7e);
      for (let j = 0; j < 9; j++) box(.12, .5 + j * .02, -.418, .3, .008, .006, ink);
      for (const s of pair) for (const t of pair) rod(s * .32, .45 + t * .27, -.418, .014, .006, chrome, PI / 2);
      box(-.2, .3, -.424, .1, .07, .03, ink); rod(-.2, .14, -.43, .014, .28, ink);
      box(-.18, .6, -.418, .14, .09, .003, paper);
      break;
    case 'sofa': {
      legs(.12, .085, walnut);
      box(0, .232, 0, w - .04, .25, .92, cloth, FABRIC);
      box(0, .583, -.35, w - .07, .69, .211, cloth, FABRIC, 0, -.10);
      for (const s of pair) box(s * (w / 2 - .122), .45, .015, .205, .46, .94, cloth, FABRIC);
      const n = w > 2 ? 3 : 2, p = (w - .442) / n;
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * p;
        box(x, .416, .11, p - .004, .16, .748, cloth, FABRIC);
        box(x, .70, -.181, p - .006, .504, .19, cloth, FABRIC, 0, -.16);
      }
      if (r() < .59) {
        const s = r.pick(pair);
        box(s * (w / 2 - .45), .656, .076, .376, .356, .163,
          r.pick([0x958669, 0x746357, 0x695a4b]), FABRIC, -.43 * s, -.32);
      }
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
    case 'table':
      legs(h - .06, .065, walnut);
      for (const s of pair) {
        box(0, h - .102, s * (d / 2 - .09), w - .18, .092, .032, wood, WOOD);
        box(s * (w / 2 - .09), h - .102, 0, .032, .092, d - .18, wood, WOOD);
      }
      box(0, h - .034, 0, w - .01, .068, d - .01, wood, WOOD);
      if (r() < .6) {
        rod(.22, h + .006, .08, .186, .012, paper);
        rod(.22, h + .066, .08, .09, .108, enamel);
        rod(.22, h + .12, .08, .078, .003, walnut);
        for (const t of pair) box(.275, h + .069 + t * .027, .08, .032, .011, .015, enamel);
        box(.288, h + .069, .08, .011, .058, .015, enamel);
      }
      break;
    case 'counter':
    case 'wardrobe':
    case 'chest': {
      box(0, .032, -.025, w - .115, .064, d - .134, walnut, WOOD);
      box(0, h / 2 + .005, -.025, w - .04, h - .09, d - .07, walnut, WOOD);
      if (name === 'chest') drawers(0, d / 2 - .052, w - .03, 4, h, wood, WOOD);
      else {
        const n = Math.round(w / .5), p = (w - .05) / n;
        for (let j = 0; j < n; j++) {
          const x = (j - (n - 1) / 2) * p;
          box(x, h / 2 + .012, d / 2 - .044, p - .009, h - .135, .04, wood, WOOD);
          const hx = x + (j % 2 ? -1 : 1) * (p / 2 - .057), hy = Math.min(1.05, h - .24);
          for (const t of pair) box(hx, hy + t * .059, d / 2 - .017, .015, .015, .029, brass, METAL);
          box(hx, hy, d / 2 - .008, .016, .146, .016, brass, METAL);
        }
      }
      box(0, h - .028, 0, w - .006, .056, d - .005, name === 'counter' ? enamel : wood, name === 'counter' ? 0 : WOOD);
      break;
    }
    case 'display': {
      // Outward-facing ranks of televisions on the cold light table.
      for (const s of pair) for (let j = -1; j <= 1; j++) {
        const x = j * .78, a = s < 0 ? PI : 0;
        const plastic = r.pick([ink, 0x4c4946, 0x5b5e60]);
        box(x, .043, s * .32, .48, .086, .41, plastic);
        box(x, .283, s * .302, .58, .421, .423, plastic);
        box(x, .294, s * .527, .69, .468, .115, plastic);
        box(x, .302, s * .584, .558, .396, .018, rubber);
        box(x, .302, s * .595, .52, .369, .018, r() < .18 ? 0x86a9be : 0x18272b, METAL);
        for (let i = 0; i < 5; i++) box(x - s * .31, .237 + i * .019, s * .585, .046, .007, .009, rubber);
        rod(x + s * .31, .213, s * .59, .027, .022, chrome, PI / 2, a);
      }
      break;
    }
    case 'bookcase':
    case 'retail':
    case 'shelf': {
      const retail = name === 'retail', backed = name !== 'shelf' || d < .75;
      const n = Math.max(3, Math.round(h / (retail ? .43 : .34))), p = (h - .04) / n;
      const col = retail ? 0x96948c : wood, frame = retail ? METAL : WOOD;
      for (const s of pair) box(s * (w / 2 - .025), h / 2, 0, .039, h, d - .014, col, frame);
      box(0, h / 2, backed ? .022 - d / 2 : 0, w - .063, h - .026, .032, retail ? 0x4a4b46 : walnut, frame);
      for (let j = 0; j <= n; j++) {
        const y = .02 + p * j;
        box(0, y, 0, w - .06, .04, d - .006, col, frame);
        if (j === n) continue;
        const density = r.range(.22, .95);
        for (let x = -.5 * w + .06; x < w * .5 - .27;) {
          const span = Math.min(r.range(.22, .47), w * .5 - .06 - x);
          if (r() < density) {
            const ht = r.range(.49, .81) * p;
            const tint = r.pick([cloth, 0x986857, paper, 0x57524c, 0x88765e, 0x40515a]);
            const depth = (backed ? d - .05 : d * .5 - .03) * r.range(.58, .92);
            for (const s of backed ? [1] : pair)
              box(x + span / 2, y + .019 + ht / 2, s * (d / 2 - .025 - depth / 2), span - .017, ht,
                depth, tint, retail ? 0 : 7);
          }
          x += span;
        }
      }
      break;
    }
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
    case 'bench':
      for (const s of pair) {
        box(s * w * .32, .188, 0, .115, .376, d * .86, ink, METAL);
        box(s * w * .32, .019, 0, .164, .038, d * .92, ink, METAL);
      }
      box(0, .289, 0, w * .65, .092, .053, ink, METAL);
      for (let j = 0; j < 6; j++) box(0, .409, (j - 2.5) * d / 6, w - .02, .082, d / 6 - .013, wood, WOOD);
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
    case 'rack':
      for (const s of pair) {
        rod(s * (w / 2 - .06), .65, 0, .035, 1.3);
        box(s * (w / 2 - .06), .048, 0, .063, .096, d - .04, ink, METAL);
      }
      rod(0, 1.29, 0, .04, w - .05, chrome, PI / 2, PI / 2);
      for (let x = -w / 2 + .13; x < w / 2 - .11; x += .095) if (r() < .77) {
        const tint = r.pick([cloth, enamel, ink, walnut]), len = r.range(.58, .91), a = r.range(-.048, .048);
        box(x, 1.15 - len / 2, 0, .071, len, .405, tint, FABRIC, a);
        box(x, 1.166, 0, .075, .091, .316, tint, FABRIC, a);
        box(x, 1.211, 0, .069, .05, .156, tint, FABRIC, a);
        rod(x, 1.257, 0, .012, .084);
      }
      if (d > .4 && r() < .4) {   // a long mirror on the end of it
        const s = r.pick(pair), t = Math.min(.56, d - .06);
        box(s * (w / 2 - .02), .95, 0, t, 1.74, .03, ink, METAL, s * PI / 2); box(s * (w / 2 - .004), .95, 0, t - .04, 1.7, .01, 0, 12, s * PI / 2);
      }
      break;
    case 'ladder':
      for (const s of pair) for (const t of pair) box(s * .179, .75, t * .1, .04, 1.51, .048, chrome, METAL, 0, -t * .122);
      for (let j = 1; j < 7; j++) box(0, .23 * j, .192 - j * .0282, .39, .03, .071, chrome, METAL);
      for (const s of pair) {
        box(s * .179, .716, 0, .029, .028, .235, ink, METAL);
        for (const t of pair) box(s * .179, .027, t * .188, .049, .054, .057, rubber);
      }
      box(0, 1.5, 0, .45, .061, .191, 0xa88e52);
      break;
    case 'shower': {
      const y = Math.min(2.31, h - .11), wall = -d / 2;
      rod(0, y / 2, wall + .056, .031, y);
      for (const t of [.29, 1.24, y - .11]) rod(0, t, wall + .032, .046, .075, chrome, PI / 2);
      rod(0, y, wall + .203, .033, .33, chrome, PI / 2);
      rod(0, y - .039, wall + .365, .035, .098);
      rod(0, y - .096, wall + .365, .155, .044, chrome, .21);
      rod(0, y - .119, wall + .36, .132, .008, ink, .21);
      rod(0, 1.19, wall + .073, .16, .081, enamel, PI / 2);
      rod(0, 1.19, wall + .127, .073, .054, chrome, PI / 2);
      rod(0, .003, .13, .219, .009, ink);
      for (let j = -4; j <= 4; j++) box(0, .009, .13 + j * .021, 2 * Math.sqrt(.0106 - (j * .021) ** 2), .01, .011, chrome, METAL);
      break;
    }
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
      for (const s of pair) { box(0, h / 2 + s * (h / 2 - .01), .02, w, .03, .09, chrome, METAL); rod(s * (w / 2 - .4), h + .2, -.03, .022, .42, ink); }   // (what it hangs by goes on up into the ceiling)
      break;
    }
    case 'poster': {   // a frame with a tube behind it and no picture in it
      box(0, h / 2, .03 - d / 2, w, h, .06, 0x3a3029, METAL);
      box(0, h / 2, .065 - d / 2, w - .12, h - .12, .03, 0x8e8b82, OPAL);
      for (const s of pair) { box(s * (w / 2 - .03), h / 2, .07 - d / 2, .06, h, .07, brass, METAL); box(0, h / 2 + s * (h / 2 - .03), .07 - d / 2, w, .06, .07, brass, METAL); }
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
    case 'mealtable': {   // table and stools in one piece, bolted down
      const top = 0xbfb7a4, stool = [0xa8452f, 0x2f6a66, 0xb98a35][Math.round(h * 1000) % 3], a0 = PI / 4;
      rod(0, h / 2, 0, .11, h - .04, ink); rod(0, .012, 0, .5, .024, ink);
      box(0, h - .02, 0, .86, .04, .86, top); box(0, h - .025, 0, .875, .028, .875, 0x5a4b3c);
      for (let k = 0; k < 4; k++) {
        const a = a0 + k * PI / 2 + PI / 4, x = Math.sin(a) * .6, z = Math.cos(a) * .6;
        rod(x / 2, .2, z / 2, .05, .6, ink, PI / 2, a); rod(x, .31, z, .055, .24, ink);
        rod(x, .445, z, .35, .045, stool); rod(x, .42, z, .3, .03, ink);
      }
      const q = r();
      if (q < .05) { box(.1, h + .012, .05, .42, .022, .32, 0x7a3326, 0, r.range(-.4, .4)); rod(.16, h + .07, .02, .075, .1, enamel); }
      else if (q < .09) rod(-.2, h + .055, .14, .075, .11, enamel);
      break;
    }
    case 'seats': {   // a stretch of a row, the seats tipped up. Now and then one is down
      const n = Math.round(w / .5), plush = 0x6a2024, wing = 0x2a2526;
      for (let j = 0; j < n; j++) {
        const x = (j - (n - 1) / 2) * .5, down = r() < .012;
        box(x, .68, -.13, .45, .62, .1, plush, FABRIC, 0, -.13);
        if (down) box(x, .45, .1, .43, .1, .42, plush, FABRIC); else box(x, .58, .02, .42, .4, .11, plush, FABRIC, 0, .16);
        box(x - .25, .3, -.04, .045, .6, .2, wing); box(x - .25, .62, .03, .055, .04, .36, wing);
      }
      box(w / 2, .3, -.04, .045, .6, .2, wing); box(w / 2, .62, .03, .055, .04, .36, wing);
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
        for (const [bit, s] of [[1, -1], [2, 1]]) if (ends & bit) { const x = s * (w / 2 - .25); rod(x, (y + 2.82) / 2, z, D, 2.82 - y + D, c); rod(x, 2.785, z, D + .06, .03, ink); }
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
    case 'lockers': {
      const n = Math.max(1, Math.round(w / .375)), p = w / n, col = r.pick([0x5f7a86, 0x8d9a94, 0x7c4a40, 0x46607c, 0xa49a7c]), dark = 0x22272a;
      box(0, .05, -.02, w - .03, .1, d - .09, ink, METAL);
      box(0, .1 + (h - .1) / 2, -.03, w - .008, h - .1, d - .075, col, METAL);
      const split = r() < .5 ? 2 : 1, dh = (h - .14) / split;
      for (let j = 0; j < n; j++) for (let k = 0; k < split; k++) {
        const x = (j - (n - 1) / 2) * p, y = .12 + dh * (k + .5);
        if (r() < .07) {   // left open: the dark inside, and the door standing out into the room
          box(x, y, d / 2 - .066, p - .02, dh - .02, .012, dark);
          const a = r.range(.9, 1.7), L = p - .02;
          box(x - p / 2 + .01 + Math.cos(a) * L / 2, y, d / 2 - .06 + Math.sin(a) * L / 2, L, dh - .016, .018, col, METAL, -a);
          continue;
        }
        box(x, y, d / 2 - .056, p - .014, dh - .014, .02, col, METAL);
        for (let t = 0; t < 3; t++) box(x, y + dh / 2 - .09 - t * .032, d / 2 - .045, p * .5, .011, .006, dark);
        box(x + p * .33, y - .02, d / 2 - .043, .022, .1, .012, chrome, METAL);
        if (r() < .16) { rod(x + p * .33, y - .075, d / 2 - .026, .03, .018, brass, PI / 2); }
      }
      box(0, h - .012, -.024, w, .024, d - .05, col, METAL);
      break;
    }
    case 'press': {
      const frame = r.pick([0x2b2e31, 0xb23a2c, 0xc9cbc7]), seat = r.pick([ink, ink, 0x7c2622, 0x26425f]);
      box(0, .43, .1, .29, .07, 1.22, seat, FABRIC);
      box(0, .37, .1, .1, .06, 1.12, frame, METAL);
      for (const s of pair) { box(s * .53, .74, -.44, .02, .02, .076, ink, METAL); for (let k = 0; k < 4; k++) box(s * .54, .62 + k * .09, -.4035, .018, .018, .003, 0x0c0d0e); box(s * .54, .28, -.27, .05, .05, .46, frame, METAL, 0, .95); }
      for (const z of [-.42, .6]) { box(0, .2, z, .06, .4, .06, frame, METAL); box(0, .025, z, .52, .05, .07, frame, METAL); }
      for (const s of pair) {
        box(s * .54, .54, -.44, .07, 1.08, .07, frame, METAL);
        box(s * .54, .025, -.36, .08, .05, .5, frame, METAL);
        box(s * .54, 1.02, -.37, .05, .03, .12, chrome, METAL);
        box(s * .54, 1.055, -.315, .05, .07, .03, chrome, METAL);
      }
      box(0, .3, -.44, 1.08, .06, .06, frame, METAL);
      barbell(0, 1.06, -.37, w - .1, r.int(0, 3));
      break;
    }
    case 'squat': {
      const frame = r.pick([0x2b2e31, 0x9a2f27, 0x3a4c5c]), X = w / 2 - .2, Z = d / 2 - .22;
      for (const a of pair) for (const b of pair) {
        box(a * X, h / 2, b * Z, .075, h, .075, frame, METAL);
        for (let k = 0; k < 9; k++) box(a * X, .45 + k * .19, b * Z + .038, .018, .018, .004, 0x0c0d0e);
      }
      for (const a of pair) { box(a * X, .05, 0, .075, .075, 2 * Z, frame, METAL); box(a * X, h - .05, 0, .075, .075, 2 * Z, frame, METAL); box(a * X, .86, 0, .04, .05, 2 * Z + .04, chrome, METAL); }
      box(0, h - .05, -Z, 2 * X, .075, .075, frame, METAL);
      rod(0, h - .06, Z, .036, 2 * X, chrome, PI / 2, PI / 2);
      box(0, .05, -Z, 2 * X, .075, .075, frame, METAL);
      const y = r.pick([.94, 1.35, 1.35]);
      for (const a of pair) box(a * X, y - .03, Z + .07, .06, .04, .1, ink, METAL);
      barbell(0, y + .012, Z + .08, w - .06, r.int(1, 4));
      for (let k = 0; k < 3; k++) if (r() < .7) disc(-X * (k & 1 ? 1 : -1), .3 + .28 * k, -Z - .07, .4 - k * .05, .045);
      break;
    }
    case 'treadmill': {
      const body = r.pick([0x33373a, 0xb9bab4, 0x23272b]);
      box(0, .13, .12, .82, .17, d - .3, body);
      box(0, .218, .2, .5, .014, d - .5, rubber);
      for (const s of pair) box(s * .33, .225, .2, .14, .03, d - .46, 0x6a6d6d, METAL);
      box(0, .2, -d / 2 + .3, .78, .2, .42, body, 0, 0, .12);
      for (const s of pair) {
        box(s * .38, .7, -d / 2 + .34, .07, 1.02, .1, body, METAL, 0, -.12);
        box(s * .38, .98, -d / 2 + .62, .05, .05, .62, rubber, 0, 0, .06);
        box(s * .36, .045, d / 2 - .1, .1, .09, .14, rubber);
      }
      rod(0, .2, d / 2 - .06, .075, .52, 0x55585a, PI / 2, PI / 2);   // (the roller the belt goes round)
      for (const s of pair) { box(s * .4, .19, d / 2 - .1, .06, .1, .14, ink); box(s * .34, .243, .2, .008, .004, d - .5, 0xd8b030); }
      box(0, .31, -d / 2 + .28, .3, .012, .2, ink, 0, 0, .12);
      box(0, .7, -d / 2 + .33, .7, .07, .05, body, METAL);
      box(.1, 1.03, -d / 2 + .5, .05, .02, .05, 0xa63c2c);
      box(0, 1.17, -d / 2 + .3, .84, .3, .09, body, 0, 0, -.5);
      box(0, 1.185, -d / 2 + .347, .4, .17, .012, 0x101719, METAL, 0, -.5);
      for (const s of pair) for (let k = 0; k < 3; k++) box(s * (.27 + k * .05), 1.14 + .02 * k, -d / 2 + .36, .035, .035, .012, k ? 0x9b9d98 : 0xa63c2c, 0, 0, -.5);
      rod(0, 1.0, -d / 2 + .5, .034, .7, chrome, PI / 2, PI / 2);
      break;
    }
    case 'bike': {
      const body = r.pick([0x2e3134, 0xc0c1bb, 0x843028]);
      for (const z of [-.4, .4]) box(0, .03, z, .46, .05, .07, ink, METAL);
      box(0, .07, 0, .07, .05, .82, ink, METAL);
      rod(0, .36, -.23, .44, .05, 0x3a3e40, PI / 2, PI / 2); rod(0, .36, -.23, .3, .064, chrome, PI / 2, PI / 2);
      // (the frame: a fork over the wheel, a tube down to the crank, and the post the saddle goes up and down in)
      for (const s of pair) box(s * .045, .24, -.23, .022, .36, .05, body, METAL);
      box(0, .36, -.02, .13, .22, .36, body); rod(0, .36, .02, .2, .15, 0x4a4e50, PI / 2, PI / 2);
      box(0, .23, .12, .07, .3, .09, body, METAL);
      box(0, .52, .17, .07, .56, .07, body, METAL, 0, .16); rod(0, .8, .215, .036, .22, chrome, .16);
      rod(.05, .76, .2, .05, .04, ink, PI / 2, PI / 2);
      box(0, .925, .26, .21, .065, .2, ink, FABRIC); box(0, .92, .1, .08, .05, .2, ink, FABRIC);
      box(0, .7, -.27, .06, .68, .06, body, METAL, 0, -.12);
      for (const s of pair) { rod(s * .17, 1.06, -.24, .032, .3, rubber, PI / 2 - .2); rod(s * .09, 1.05, -.36, .03, .2, chrome, PI / 2, PI / 2); rod(s * .1, .33 + s * .12, .02, .02, .1, chrome, PI / 2, PI / 2); box(s * .15, .33 + s * .12, .02, .09, .025, .1, rubber); }
      box(0, 1.09, -.37, .2, .13, .03, 0x161b1d, 0, 0, -.5);
      break;
    }
    case 'cable': {
      const X = w / 2 - .22;
      for (const s of pair) {
        for (const t of pair) box(s * X + t * .15, h / 2, -.12, .05, h, .07, 0xc6c8c4, METAL);
        stack(s * X, -.12, .24, r.int(8, 14));
        box(s * X, .03, 0, .4, .06, d - .1, 0xc6c8c4, METAL);
        box(s * (X + .13), .78, -.075, .006, 1.3, .15, 0x8b9094, METAL);   // (a guard beside the weights)
        for (const y of [.12, h - .13]) rod(s * X, y, .02, .13, .03, ink, PI / 2, PI / 2);
        rod(s * X, h * .52, .12, .03, h - .16, chrome);
        const y = r.range(.5, h - .35);
        box(s * X, y, .13, .09, .16, .09, ink, METAL); rod(s * X - s * .08, y, .18, .09, .02, ink, PI / 2, PI / 2);
        rod(s * X - s * .08, y - .16, .2, .007, .3, ink); rod(s * X - s * .08, y - .32, .2, .03, .13, rubber, PI / 2, PI / 2);
      }
      box(0, h - .05, -.12, w - .1, .09, .09, 0xc6c8c4, METAL);
      break;
    }
    case 'legpress': {
      const f = r.pick([0xc6c8c4, 0x34383b]);
      // (two rails go up from the seat to a frame at the back; the plate runs on them)
      for (const s of pair) {
        box(s * .42, .04, 0, .07, .08, d - .1, f, METAL); box(s * .42, .72, -.32, .06, 1.62, .06, f, METAL, 0, -.86);
        rod(s * .3, .78, -.3, .04, 1.5, chrome, -.86); rod(s * .3, .92, -.46, .075, .16, ink, -.86);
        box(s * .42, .64, -.86, .07, 1.2, .07, f, METAL); box(s * .42, .16, .28, .07, .2, .07, f, METAL);
        box(s * .36, 1.23, -.87, .16, .06, .06, f, METAL); box(s * .36, .27, .27, .16, .06, .06, f, METAL);
        rod(s * .34, .47, .42, .034, .3, chrome, .35); rod(s * .34, .6, .47, .042, .11, rubber, .35);
      }
      for (const z of [.72, -.86]) box(0, .04, z, .84, .07, .07, f, METAL);
      box(0, 1.23, -.89, .84, .07, .06, f, METAL);
      for (let k = -2; k <= 2; k++) box(k * .15, 1.03, -.53, .03, .012, .56, rubber, 0, 0, .72);
      rod(0, .92, -.5, .05, 1.0, chrome, PI / 2, PI / 2);
      box(0, 1.0, -.56, .84, .05, .62, 0x4b4f50, METAL, 0, .72);
      box(0, .62, .5, .46, .09, .78, ink, FABRIC, 0, -.72); box(0, .34, .2, .46, .09, .42, ink, FABRIC, 0, .2);
      box(0, .2, .5, .3, .36, .5, f, METAL);
      for (const s of pair) for (let k = r.int(0, 3); k > 0; k--) disc(s * (.5 + k * .05), .92, -.5, .42, .045);
      break;
    }
    case 'dumbbells': {
      for (const s of pair) box(s * (w / 2 - .05), h * .46, 0, .06, h * .92, .4, 0x2b2e31, METAL, 0, 0);
      for (let k = 0; k < 3; k++) {
        const y = .22 + k * .32;
        for (const t of pair) box(0, y + t * .02, t * .1 - k * .02, w - .06, .03, .05, 0x2b2e31, METAL, 0, .24);
        const p = .27 - k * .045;
        for (let x = -w / 2 + .18; x < w / 2 - .14; x += p) if (r() < .82) dumbbell(x, y + .075 + .018 * (2 - k), -k * .02, .8 + .3 * (2 - k) + .1 * r(), r.range(-.12, .12));
      }
      break;
    }
    case 'pulldown': {
      const f = 0xc6c8c4;
      box(0, .04, 0, .1, .08, d - .1, f, METAL); box(0, .04, -d / 2 + .2, .8, .08, .1, f, METAL); box(0, .04, d / 2 - .15, .6, .08, .1, f, METAL);
      for (const s of pair) box(s * .17, h / 2, -d / 2 + .2, .05, h, .07, f, METAL);
      stack(0, -d / 2 + .2, .28, r.int(9, 15));
      box(0, h - .05, -.18, .08, .08, d * .66, f, METAL); rod(0, h - .12, .26, .12, .03, ink, PI / 2, PI / 2);
      const y = h - r.range(.32, .6);
      rod(0, (h - .12 + y) / 2, .3, .007, h - .12 - y, ink);
      rod(0, y, .3, .034, .7, chrome, PI / 2, PI / 2); for (const s of pair) rod(s * .42, y - .04, .3, .034, .2, rubber, PI / 2 + .45 * s, PI / 2);
      box(0, .46, .26, .34, .08, .34, ink, FABRIC); box(0, .23, .26, .07, .4, .07, f, METAL);
      box(0, .62, .02, .5, .11, .12, ink, FABRIC); box(0, .34, .02, .05, .56, .05, f, METAL);
      box(0, .73, -d / 2 + .265, .4, 1.3, .008, 0x8b9094, METAL);   // (a guard over the weights)
      rod(0, h - .12, -d / 2 + .3, .12, .03, ink, PI / 2, PI / 2); rod(0, (h + .5) / 2, -d / 2 + .245, .007, h - .8, ink);
      break;
    }
    case 'hurdle': {
      const c = r.pick([0xc8442f, 0xdcdcd2, 0x2f6aa0, 0xd8b030]), tip = r() < .22;
      for (const s of pair) { rod(s * (w / 2 - .08), h / 2 - .02, -.12, .032, h - .06, chrome); box(s * (w / 2 - .08), .018, .06, .036, .034, d - .06, chrome, METAL); }
      box(0, h - .05, -.105, w - .04, .085, .028, 0xe2e0d6, 0, 0, tip ? .1 : 0);
      for (const x of [-.36, 0, .36]) box(x * w, h - .05, -.0895, w * .13, .085, .004, c, 0, 0, tip ? .1 : 0);
      break;
    }
    case 'box': {
      const s = Math.min(w, d) - .1, a = r.range(-.12, .12);
      box(0, h / 2, 0, s, h - .01, s * .86, 0xc79a62, WOOD, a);
      for (const t of pair) box(Math.sin(a) * t * s * .431, h * .66, Math.cos(a) * t * s * .431, .15, .055, .006, ink, 0, a);
      break;
    }
    case 'cart': {
      for (const a of pair) for (const b of pair) { rod(a * (w / 2 - .06), h / 2 + .04, b * (d / 2 - .06), .028, h - .1); rod(a * (w / 2 - .06), .045, b * (d / 2 - .06), .08, .03, rubber, PI / 2, PI / 2); }
      for (const y of [.14, h * .5, h - .03]) for (const s of pair) { rod(0, y, s * (d / 2 - .06), .02, w - .12, chrome, PI / 2, PI / 2); rod(s * (w / 2 - .06), y, 0, .02, d - .12, chrome, PI / 2); }
      for (let x = -w / 2 + .18; x < w / 2 - .1; x += .16) for (const s of pair) rod(x, h * .55, s * (d / 2 - .06), .008, h * .82);
      box(0, .13, 0, w - .13, .015, d - .13, 0x6d7272, METAL);
      const kind = r.pick(BALLS), D = kind[1], nx = Math.max(1, Math.floor((w - .16) / D)), nz = Math.max(1, Math.floor((d - .16) / D));
      for (let k = 0; k < 3; k++) for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const y = .14 + D * (.5 + k * .84);
        if (y + D / 2 > h - .02 && k || r() < .12 + .3 * k || nx * nz * k > 60) continue;
        ball(kind, (i - (nx - 1) / 2 + (k & 1 ? .2 : 0)) * D * .98, y, (j - (nz - 1) / 2 + (k & 1 ? .2 : 0)) * D * .96);
      }
      break;
    }
    case 'vault': {
      const n = 5, p = (h - .16) / n;
      for (let k = 0; k < n; k++) {
        const t = 1 - k * .034, y = .02 + p * (k + .5);
        box(0, y, 0, (w - .08) * t, p - .014, (d - .1) * t * (1 - k * .03), 0xb98a52, WOOD);
        if (k % 2 === 0) for (const s of pair) box(0, y, s * (d - .1) * t * (1 - k * .03) / 2, .2, .045, .008, ink);
      }
      box(0, h - .08, 0, (w - .08) * .84, .15, (d - .1) * .76, 0x8a5a34, FABRIC);
      break;
    }
    case 'mats': {
      const n = Math.round(h / .15);
      for (let k = 0; k < n; k++) box(r.range(-.05, .05), .075 + k * .15, r.range(-.05, .05), w - .14, .142, d - .14, r.pick([0x24488c, 0x24488c, 0x2c5a4a, 0x8c2f2a]), FABRIC, r.range(-.035, .035));
      break;
    }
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
    case 'beam':
      box(0, h - .07, 0, w - .06, .13, .11, 0xb98a5c, FABRIC);
      for (const s of pair) { box(s * w * .34, h / 2 - .07, 0, .07, h - .14, .07, chrome, METAL); box(s * w * .34, .03, 0, .1, .055, d - .02, 0x3a4c6c, METAL); }
      break;
    case 'goal': {   // (its posts stand on the front row; the net hangs behind)
      const Z = d / 2 - .25, X = w / 2 - .25, white = 0xe3e2da;
      for (const s of pair) { box(s * X, h / 2, Z, .1, h, .1, white, 0, 0, 0, true); rod(s * X, .03, 0, .04, 2 * Z, chrome, PI / 2); rod(s * X, h * .52, .02, .028, Math.hypot(h - .05, 2 * Z - .1), chrome, -Math.atan2(2 * Z - .1, h - .05) * -1); }
      box(0, h - .05, Z, .1, 2 * X + .1, .1, white, 0, PI / 2, PI / 2, true);
      rod(0, .03, -Z, .04, 2 * X, chrome, PI / 2, PI / 2);
      box(0, h / 2, 0, 2 * X, Math.hypot(h, 2 * Z), .004, 0xd9d9d2, NET, 0, Math.atan2(2 * Z, h));
      break;
    }
    // small things, only ever loose
    // the boards round a rink: `dasher` a straight piece of them along x, `dashbend` a quarter of a circle about a point off at -x, -z
    case 'dasher': case 'dashbend': {
      const seg = (x, z, len, a, n) => {
        const at = (u, y, v, W, H, D, c, m) => box(x + Math.cos(a) * u + Math.sin(a) * v, y, z - Math.sin(a) * u + Math.cos(a) * v, W, H, D, c, m, a);
        at(0, h / 2, 0, len - .008, h - .1, .15, 0xe4e6e3); at(0, .12, 0, len, .17, .165, 0xc9a02c); at(0, h - .025, 0, len + .02, .05, .19, 0x2c5796);
        if (n % 3 === 0 && r() < .5) for (const s of pair) if (r() < .6) at(r.range(-.15, .15), h * .56, s * .0755, Math.min(len - .3, r.range(.8, 1.5)), .44, .004, r.pick([0xcfd3cf, 0xd8dcd8, 0xb9c4cc, 0xd6cfb4]));   // (where something used to be advertised)
        at(0, h + .46, 0, len - .03, .92, .012, 0xaebfc2, 5);
        at(-len / 2, h + .45, 0, .035, .95, .05, 0x8f9697, METAL);
      };
      if (name === 'dasher') { seg(0, .16, w, 0, r.int(0, 2)); break; }   // (at the outer edge of its cells: the ice comes right up to it)
      const R = w + .16, n = Math.max(3, Math.round(R * Math.PI / 2 / 1.1)), p = Math.PI / 2 / n;
      for (let k = 0; k < n; k++) { const a = (k + .5) * p; seg(-w / 2 - .25 + R * Math.sin(a), -d / 2 - .25 + R * Math.cos(a), 2 * R * Math.tan(p / 2) + .06, a, 1); }
      break;
    }
    case 'resurfacer': {   // the machine that makes the ice new: a tank on wheels, a seat behind it, and a blade as wide as itself
      const col = r.pick([0x2d5b9c, 0xb8bcb8, 0x9c3a30]), dark = 0x26292c;
      box(0, .52, .05, w - .5, .3, d - .7, dark, METAL);
      for (const a of pair) for (const z of [.95, -.75]) { rod(a * (w / 2 - .2), .36, z, .72, .26, rubber, PI / 2, PI / 2); rod(a * (w / 2 - .075), .36, z, .34, .03, 0xb9bcb8, PI / 2, PI / 2); }
      box(0, 1.14, .62, w - .22, .92, 2.05, col, METAL); box(0, 1.66, .62, w - .16, .13, 2.12, 0xdadcd8, METAL); box(0, 1.03, .62, w - .2, .12, 2.07, 0xe6e6e0, METAL);
      box(0, .84, -.95, w - .24, .42, 1.1, col, METAL); box(0, 1.08, -.95, w - .3, .06, 1.0, dark);
      box(0, 1.22, -1.02, .5, .12, .46, ink, FABRIC); box(0, 1.5, -1.27, .5, .5, .1, ink, FABRIC, 0, -.1);
      rod(0, 1.42, -.5, .04, .55, dark, -.5); rod(0, 1.66, -.63, .4, .03, ink, 1.05);
      box(0, .3, -d / 2 + .2, w - .04, .42, .36, 0xb9bcb8, METAL); box(0, .06, -d / 2 + .12, w, .1, .1, dark, METAL); box(0, .04, -d / 2 + .02, w - .1, .06, .02, 0x6b7d86, FABRIC);
      for (const s of pair) { rod(s * .62, .98, 1.665, .19, .05, 0xf0ead0, PI / 2); rod(s * .62, .98, 1.655, .23, .04, chrome, PI / 2); rod(s * (w / 2 - .14), 1.42, -.9, .035, .75, 0xc9a02c); }
      rod(0, 1.8, -.9, .035, w - .25, 0xc9a02c, PI / 2, PI / 2);
      rod(-w / 2 + .2, 1.95, -.2, .1, .5, dark);
      break;
    }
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
    case 'scores': {   // two sets side by side, hung from the ceiling (y = 0), their backs to the pins
      for (const s of pair) {
        const x = s * .62, y = -h + .36, on = r() < .16;
        for (const t of pair) rod(x + t * .3, y / 2 + .16, .05, .03, -y - .3, 0x3a3d40);
        box(x, y, .08, .92, .66, .3, 0x2a2c30); box(x, y, .26, .62, .46, .16, 0x232528); box(x, y, -.075, .84, .6, .02, 0x191b1e);
        box(x, y + .01, -.088, .7, .5, .012, on ? 0xa8c4dc : 0x20292a, on ? OPAL : METAL);
      }
      break;
    }
    case 'dumbbell': dumbbell(0, .07 * h / .15, 0, h / .15, 0); break;
    case 'kettlebell':
      ball(['', w, 24], 0, w / 2, 0, r.pick([0x26282b, 0x26282b, 0x7a2a26, 0x2a4a78]));
      for (const s of pair) rod(s * w * .3, w * .98, 0, .028, w * .42, 0x2b2d30, 0, 0);
      rod(0, w * 1.18, 0, .032, w * .66, 0x2b2d30, PI / 2, PI / 2);
      break;
    case 'plate': disc(0, h / 2, 0, h, d, r.pick([0x1b1c1e, 0x1b1c1e, 0x9c2e28, 0x27508c, 0xc0a02e])); break;
    case 'barbell': barbell(0, h / 2, 0, w, r.int(1, 3)); break;
    case 'football': case 'basketball': case 'tennis': case 'volleyball': case 'medicine': case 'bowling':
      ball(BALLS.find((b) => b[0] === name), 0, h / 2, 0); break;
    case 'bat': {
      const c = r.pick([0xb98a55, 0x33363a, 0x8c8f90]);
      for (const [z, D, L] of [[-.26, .066, .3], [-.03, .054, .2], [.14, .038, .18], [.31, .029, .22]]) rod(0, .034, z, D, L + .01, c, PI / 2);
      rod(0, .034, .425, .05, .02, c, PI / 2);
      break;
    }
    case 'racket': {
      const c = r.pick([0xb4342c, 0x22252a, 0x2f66a8, 0xc8a832]), R = w / 2 - .01, L = .17;
      for (let k = 0; k < 14; k++) {
        const a = (k + .5) / 14 * 2 * PI, u = R * Math.sin(a), v = L * Math.cos(a), t = Math.atan2(R * Math.cos(a), -L * Math.sin(a));
        rod(u, .015, v - .15, .02, 2 * PI * .5 * (R + L) / 14 * 1.12, c, PI / 2, t);
      }
      for (let k = -5; k <= 5; k++) { const q = Math.sqrt(1 - (k / 6) ** 2); rod(k * R / 6, .015, -.15, .003, 2 * L * q, 0xd8d6c4, PI / 2); rod(0, .015, -.15 + k * L / 6, .003, 2 * R * q, 0xd8d6c4, PI / 2, PI / 2); }
      rod(0, .015, .2, .032, .32, 0x1d1e20, PI / 2);
      break;
    }
    case 'cone': {
      const c = r.pick([0xe2622a, 0xe2622a, 0xd8d23a]);
      box(0, .01, 0, w - .01, .02, w - .01, c);
      for (let k = 0; k < 6; k++) rod(0, .03 + (h - .03) * (k + .5) / 6, 0, w * (.72 - .1 * k), (h - .03) / 6 + .003, k === 3 ? 0xe5e3da : c);
      break;
    }
    case 'shoe': {
      const c = r.pick([0xdcdad2, 0x26282b, 0xa83a30, 0x2d5c9a]), t = r.pick([0xdcdad2, 0xc0502f, 0x2c2e31]);
      box(0, .014, 0, w * .92, .028, d, 0xdedcd2); box(0, .055, -.01, w * .84, .06, d * .9, c, FABRIC, 0, .06);
      box(0, .09, -d * .26, w * .8, .07, d * .4, c, FABRIC); box(0, .1, -d * .3, w * .5, .07, d * .26, ink);
      for (let k = 0; k < 4; k++) box(0, .094 - k * .009, .005 + k * .024, w * .5, .008, .008, t);
      for (const s of pair) box(s * w * .42, .05, .0, .006, .02, d * .4, t, 0, 0, .3);
      break;
    }
    case 'bottle':
      rod(0, h * .42, 0, w, h * .82, r.pick([0xb8c4c4, 0x2e67a4, 0xb04034, 0x2f3336]));
      rod(0, h * .87, 0, w * .62, h * .12, ink); rod(0, h * .96, 0, w * .3, h * .08, enamel);
      break;
    case 'javelin':
      rod(0, h * .5, 0, .026, h * .94, r.pick([0xd8d6cc, 0xb03a2e, 0x2f66a8]));
      rod(0, h * .52, 0, .036, .16, ink); rod(0, .04, 0, .014, .09); rod(0, h - .05, 0, .012, .1);
      break;
    case 'hoop': {   // a backboard and its ring
      box(0, .52, -.26, w - .04, 1.02, .035, 0xdfe0da); box(0, .3, -.236, .6, .03, .006, 0xb23a2c); box(0, .74, -.236, .6, .03, .006, 0xb23a2c);
      for (const s of pair) box(s * .3, .52, -.236, .03, .47, .006, 0xb23a2c);
      for (let k = 0; k < 14; k++) { const a = (k + .5) / 14 * 2 * PI; rod(.225 * Math.sin(a), .27, .03 + .225 * Math.cos(a), .02, .105, 0xd0552c, PI / 2, a + PI / 2); }
      box(0, .27, -.22, .16, .06, .07, 0xd0552c, METAL);
      for (let k = 0; k < 10; k++) { const a = k / 10 * 2 * PI; rod(.19 * Math.sin(a), .07, .03 + .19 * Math.cos(a), .009, .4, 0xdeddd4, -.24, a + PI); }
      break;
    }
    case 'paddle': {   // table tennis
      rod(0, .012, -.05, .155, .012, r.pick([0xb02c26, 0x1c1d1f]), 0); box(0, .012, .07, .03, .022, .11, 0xb98a55, WOOD);
      break;
    }
    case 'skipping': {
      for (let k = 0; k < 22; k++) { const t = k / 22, a = t * 11, R = .13 + .16 * t; rod(R * Math.sin(a), .008, R * Math.cos(a), .009, .5 * R + .04, 0x23262a, PI / 2, a + PI / 2); }
      for (const s of pair) rod(s * .3, .014, .12 * s, .028, .14, 0xb23a2c, PI / 2, .6 * s);
      break;
    }
    // ---- the playground
    case 'net':   // from a padded edge up to the floor above it, laced to two rails
      box(0, .56, 0, w, 1.12, .006, 0x2b2d33, NET);
      for (const y of [.05, 1.1]) rod(0, y, 0, .034, w, 0x3a3d44, PI / 2, PI / 2);
      break;
    case 'pole':   // what holds a slide up
      rod(0, h / 2, 0, .07, h, 0x8d9296); rod(0, h - .03, 0, .17, .05, 0x6b7074);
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
      for (let x = -w / 2 + .25; x < w / 2; x += .5) { rod(x, h + .07, -d / 2 + .09, .02, .15); rod(x, h + .14, -d / 2 + .13, .018, .1, chrome, PI / 2); }
      box(0, h + .79, -d / 2 + .012, w - .16, .94, .02, 0xa9b2b3, METAL); box(0, h + .79, -d / 2 + .0235, w - .2, .9, .01, 0, 12);   // (a mirror, for once as high as somebody tall)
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
