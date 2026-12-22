// Parametric assemblies in metres. Origin at the centre of the footprint on the floor,
// +z faces the room. Both the worker and the optional Sculta studio use these recipes.
// emit(x,y,z, width,height,depth, sRGB, finish, yaw,pitch, cylindrical)
const WOOD = 1, METAL = 2, FABRIC = 3, OPAL = 4;
const ink = 0x242729, rubber = 0x141519, chrome = 0xb7bbb8, enamel = 0xd4cfc0;
const oak = 0x956844, walnut = 0x634331, brass = 0xb29862, paper = 0xe6dfc9;
const pair = [-1, 1], PI = Math.PI;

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
  }
}
