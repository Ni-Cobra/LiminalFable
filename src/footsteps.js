// One short mono buffer per footfall. A rubber sole compresses and slaps
// down, the surface rings, then the shoe slips a little as it rolls off.
// All times in seconds. 24 kHz is plenty for the mic's passband.
export const SHOE_RATE = 24000;

const floors = {
  // Modes are [Hz, decay time, strength]. The second pair on hollow
  // surfaces is deliberately inharmonic.
  hard:    { modes: [[410,.009,.038], [1360,.005,.028]], slap: 3100, drag: .028, grit:  2, send: .75 },
  lino:    { modes: [[320,.012,.035], [770,.006,.019]],  slap: 1800, drag: .045, grit:  0, send: .42 },
  carpet:  { modes: [[190,.010,.023]],                   slap:  420, drag: .037, grit:  0, send: .14 },
  wood:    { modes: [[168,.028,.060], [386,.019,.032]],  slap: 1450, drag: .031, grit:  1, send: .55 },
  metal:   { modes: [[315,.049,.043], [854,.033,.026], [2430,.022,.015]], slap: 4200, drag: .032, grit:  4, send: .85 },
  asphalt: { modes: [[280,.009,.031]],                   slap: 2100, drag: .054, grit: 19, send: .24 },
  rubber:  { modes: [[205,.009,.028]],                   slap:  930, drag: .063, grit:  1, send: .38 },
  mat:     { modes: [[92,.031,.052], [158,.021,.024]],   slap:  480, drag: .058, grit:  0, send: .3 },
  sand:    { modes: [[118,.012,.017]],                   slap:  430, drag: .11,  grit: 58, send: .12 },
  // (hollow plastic, dozens of them, knocking together round a shin)
  balls:   { modes: [[610,.010,.034], [930,.007,.024], [1480,.005,.016]], slap: 1250, drag: .06, grit: 34, send: .4 },
  // (tape strung between a hundred springs: a soft drum, and a little of them all)
  bed:     { modes: [[58,.052,.075], [131,.034,.03], [1130,.03,.006], [1720,.022,.004]], slap: 390, drag: .05, grit: 0, send: .3 },
  // (rubber on wet glass: no weight in it, and a long slip)
  ice:     { modes: [[540,.006,.022], [2150,.004,.018]], slap: 3900, drag: .1, grit: 9, send: .8 },
  grass:   { modes: [[147,.011,.019]],                   slap:  540, drag: .072, grit: 32, send: .12 },
};

// Damped movement after an impulse. Rotate through the samples by recurrence.
function ring(out, at, hz, decay, gain) {
  const phase = 2 * Math.PI * hz / SHOE_RATE, r = Math.exp(-1 / (decay * SHOE_RATE));
  const a = 2 * r * Math.cos(phase), b = r * r;
  let x = 0, last = -Math.sin(phase) * gain / r;
  const start = Math.floor(at * SHOE_RATE), end = Math.min(out.length, start + 7 * decay * SHOE_RATE);
  for (let i = start; i < end; i++) {
    out[i] += x;
    const next = a*x - b*last;
    last = x; x = next;
  }
}

// A patch of friction. Differences of two low passes, with a noisy
// envelope so the fabric catches unevenly during longer strokes.
function rub(out, at, hz, attack, decay, gain, random) {
  const k = 1 - Math.exp(-2 * Math.PI * hz / SHOE_RATE);
  const a = Math.exp(-1 / (attack * SHOE_RATE)), d = Math.exp(-1 / (decay * SHOE_RATE));
  let hi = 0, lo = 0, rise = 1, tail = 1, pressure = 1, target = 1;
  const start = Math.floor(at * SHOE_RATE), end = Math.min(out.length, start + 6 * decay * SHOE_RATE);
  for (let i = start; i < end; i++) {
    if (i % 119 === 0) target = .35 + 1.3 * random();
    pressure += .038 * (target - pressure);
    hi += k * (random() * 2 - 1 - hi);
    lo += k * .26 * (hi - lo);
    out[i] += (hi - lo) * pressure * (1 - rise) * tail * gain;
    rise *= a; tail *= d;
  }
}

export function footfall(out, kind, run, left, force, random = Math.random) {
  const floor = floors[kind] || floors.hard;
  const pitch = (left ? .95 : 1.02) * (.93 + .14 * random());
  const roll = (run ? .028 : .056) * (.75 + .5 * random());
  const soft = floor.slap < 600;
  function contact(at, weight, hz) {
    const v = weight * force;
    ring(out, at, hz * pitch, .019, v * .087);
    ring(out, at + .003, 1.63 * hz * pitch, .013, v * .033);
    rub(out, at, 380, .002, .024, v * .19, random);
    rub(out, at, floor.slap * pitch, soft ? .006 : .0006, soft ? .027 : .010, v * .123, random);
    for (const [f, decay, level] of floor.modes) {
      ring(out, at + random() * .002, f * (.95 + .1 * random()), decay, level * v);
    }
  }
  contact(0, run ? .83 : 1, soft ? 76 : 99);
  contact(roll, (run ? .91 : .56) * (.8 + .4 * random()), 121);
  const slip = (.45 + random()) * floor.drag * force;
  rub(out, roll * .65, soft ? 2100 : 1550, .009, .034, slip, random);
  rub(out, roll * 2 + random() * .055, 2850, .012, .023, slip * .72, random);
  // Individual stones and blades under the travelling load.
  for (let i = 0; i < floor.grit; i++) {
    const at = random() ** 2 * (run ? .105 : .18);
    rub(out, at, 1450 + 4200 * random(), .0003, .001 + random() * .006, slip * random(), random);
  }
  return floor.send;
}
