// One short mono buffer per footfall. A rubber sole compresses and slaps
// down, the surface answers, then the shoe slips a little as it rolls off.
// All times in seconds. 24 kHz is plenty for the mic's passband.
//
// Most people hear this on a phone, whose speaker has nothing under 300 or 400 Hz: a floor cannot be told by its thud. Each has
// to be somebody else above that: in how bright its knock is, how long it rings, and what goes on after the shoe is down.
import { vnoise } from './rng.js';

export const SHOE_RATE = 24000;

// modes   what rings: [Hz, decay time, strength] each. On hollow things deliberately inharmonic
// slap    the sole on it: [Hz, decay time, strength]; soft: it goes down into it, and has no edge
// drag    the shoe slipping as it rolls off: [Hz, strength]
// grit    stones, grains or blades under the load: [how many, from Hz, up to so much more, how long they go on, strength]
// after   what comes once it is down (AFTER)
// ring    how much of it goes back and forth between hard walls (`flutter`); send: how much the room gets
// secs    how long all of it lasts
const floors = {
  hard:     { modes: [[640,.008,.036], [1390,.007,.040], [2710,.005,.034]], slap: [3600,.006,.170], drag: [2600,.014], ring: .45, send: .8 },
  lino:     { modes: [[320,.012,.030], [590,.014,.050]], slap: [1050,.015,.150], drag: [1200,.024], after: 'peel', send: .4 },
  carpet:   { modes: [[190,.010,.023]], slap: [400,.026,.230], soft: true, drag: [640,.070], after: 'pile', send: .12 },
  soaked:   { modes: [[170,.012,.023]], slap: [340,.031,.140], soft: true, drag: [480,.030], after: 'squelch', send: .16, secs: .5 },   // (carpet with water in it)
  wood:     { modes: [[148,.030,.050], [276,.044,.066], [468,.036,.066], [905,.012,.040]], slap: [900,.008,.080], drag: [900,.016], after: 'creak', send: .55, secs: .5 },
  metal:    { modes: [[312,.090,.024], [655,.140,.022], [1130,.120,.022], [1870,.090,.020], [2960,.060,.018]], slap: [4200,.005,.130], drag: [3000,.014], after: 'rattle', ring: .25, send: .85, secs: .95 },
  hollow:   { modes: [[97,.080,.070], [214,.050,.060], [383,.060,.050], [742,.040,.034], [1240,.020,.016]], slap: [820,.014,.110], drag: [900,.030], after: 'pile', send: 1.1, secs: .6 },   // (a thin floor with nothing under it, and something laid on it)
  concrete: { modes: [[250,.008,.030]], slap: [1900,.007,.130], drag: [2700,.075], grit: [11, 3000, 2600, .15, .090], ring: .15, send: .6 },
  asphalt:  { modes: [[280,.009,.031]], slap: [1500,.010,.123], drag: [1700,.054], grit: [24, 1700, 3200, .18, .100], send: .24 },
  rubber:   { modes: [[205,.012,.040], [430,.012,.046]], slap: [560,.014,.120], drag: [640,.030], after: 'squeak', send: .36 },
  mat:      { modes: [[92,.031,.060], [158,.024,.040]], slap: [280,.040,.210], soft: true, drag: [380,.030], after: 'sigh', send: .22, secs: .5 },
  sand:     { modes: [[118,.012,.017]], slap: [520,.020,.050], soft: true, drag: [1500,.030], grit: [90, 1500, 1500, .24, .090], send: .1 },
  grass:    { modes: [[147,.011,.019]], slap: [420,.022,.080], soft: true, drag: [4200,.040], grit: [24, 3800, 1900, .20, .045], after: 'swish', send: .1 },
  // (tile with a film of water on it, which is under the shoe before the shoe is down)
  wet:      { modes: [[610,.007,.020], [1310,.006,.016]], slap: [1500,.013,.120], drag: [1300,.010], after: 'film', ring: 1, send: 1, secs: .62 },
  // (hollow plastic, dozens of them, knocking together round a shin)
  balls:    { modes: [[610,.010,.034], [930,.007,.024], [1480,.005,.016]], slap: [1250,.010,.123], drag: [1550,.060], grit: [34, 1450, 4200, .18, .060], send: .4 },
};
floors.water = { ...floors.hard, ring: .8 };   // (audio.js lays the splash over it)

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

// A patch of friction: noise in a band round `hz`, steep above it (or every floor hisses alike), with a noisy
// envelope so the fabric catches unevenly during longer strokes. (to: it moves there while it lasts)
function rub(out, at, hz, attack, decay, gain, random, to = hz) {
  let k = 1 - Math.exp(-2 * Math.PI * hz / SHOE_RATE);
  const a = Math.exp(-1 / (attack * SHOE_RATE)), d = Math.exp(-1 / (decay * SHOE_RATE)), glide = (to / hz) ** (119 / (2.5 * (attack + decay) * SHOE_RATE));
  let hi = 0, top = 0, lo = 0, rise = 1, tail = 1, pressure = 1, target = 1, f = hz;
  const start = Math.floor(at * SHOE_RATE), end = Math.min(out.length, start + 6 * decay * SHOE_RATE);
  for (let i = start; i < end; i++) {
    if (i % 119 === 0) {
      target = .35 + 1.3 * random();
      if (to !== hz) { f = to > hz ? Math.min(to, f * glide) : Math.max(to, f * glide); k = 1 - Math.exp(-2 * Math.PI * f / SHOE_RATE); }
    }
    pressure += .038 * (target - pressure);
    hi += k * (random() * 2 - 1 - hi);
    top += k * (hi - top);
    lo += k * .3 * (top - lo);
    out[i] += 1.5 * (top - lo) * pressure * (1 - rise) * tail * gain;
    rise *= a; tail *= d;
  }
}

// Air shut in water, let go: a small round note that rises as it gets out
function bubble(out, at, hz, up, decay, gain) {
  const start = Math.floor(at * SHOE_RATE), n = Math.min(out.length - start, Math.floor(6 * decay * SHOE_RATE));
  const k = Math.exp(-1 / (decay * SHOE_RATE)), rise = .0012 * SHOE_RATE;
  for (let i = 0, a = gain, p = 0; i < n; i++, a *= k) {
    p += 2 * Math.PI * hz * (1 + up * (1 - a / gain)) / SHOE_RATE;
    out[start + i] += a * Math.sin(p) * Math.min(1, i / rise);
  }
}

// What a floor does once the shoe is on it, and when it leaves. v: how hard; off: when the shoe comes off again; o.puddle: 0..1
const AFTER = {
  // the pile laid over by the sole, and getting up again
  pile(out, v, off, random) { rub(out, .012, 800, .022, .036, .130 * v, random, 540); rub(out, off, 720, .02, .03, .080 * v, random, 1050); },
  // vinyl holds on to a clean sole, and lets go of it with a tick
  peel(out, v, off, random) { for (let i = 0; i < 4; i++) rub(out, off + i * .009 + .005 * random(), 2100 + 900 * random(), .0006, .004, .13 * v * random(), random); },
  // a board under strain, sometimes
  creak(out, v, off, random) {
    if (random() > .16) return;
    let at = .05 + .05 * random(), hz = 560 + 260 * random();
    for (let i = 0, n = 9 + Math.floor(9 * random()), gap = .013; i < n; i++, at += gap, gap *= .95 + .09 * random()) ring(out, at, hz *= 1.012, .006, .024 * v * Math.sin(Math.PI * (i + .5) / n) ** .5);
  },
  // a tread that is not screwed down all the way
  rattle(out, v, off, random) { for (let i = 0; i < 4; i++) ring(out, .018 + i * (.016 + .012 * random()), 2350 + 900 * random(), .012, .030 * v * .62 ** i); },
  squeak(out, v, off, random) {
    if (random() > .3) return;
    const hz = 1150 + 500 * random();
    for (let i = 0; i < 26; i++) ring(out, off - .03 + i / hz * 1.5, hz, .003, .009 * v * Math.sin(Math.PI * (i + .5) / 26));
  },
  // the air going out of the foam, and vinyl creasing
  sigh(out, v, off, random) { rub(out, .03, 420, .06, .07, .20 * v, random, 300); for (let i = 0; i < 3; i++) rub(out, .08 + .16 * random(), 1500 + 500 * random(), .002, .008, .06 * v * random(), random); },
  swish(out, v, off, random) { rub(out, .004, 3900, .034, .055, .10 * v, random, 5200); rub(out, off, 4600, .024, .036, .05 * v, random); },
  // water pressed out of a carpet, and drawn back in
  squelch(out, v, off, random) {
    rub(out, .010, 420, .016, .034, .15 * v, random, 800);
    rub(out, off, 750, .022, .024, .11 * v, random, 320);
    for (let i = 0; i < 7; i++) bubble(out, .02 + (off + .02) * random(), 300 + 420 * random(), .8, .008 + .008 * random(), .024 * v * (.4 + random()));
  },
  // A film of it: slapped out from under the sole, then the sole sucks at the tile as it lifts, and what was thrown up comes down
  film(out, v, off, random, { puddle = 0 }) {
    rub(out, .001, 1100, .0015, .020 + .02 * puddle, (.13 + .05 * puddle) * v, random, 2900);
    rub(out, .010, 4200, .012, .030 + .03 * puddle, (.060 + .04 * puddle) * v, random);
    if (puddle > .2) { bubble(out, .012, 210, 1.1, .024, .10 * puddle * v); rub(out, .03, 800, .03, .05, .07 * puddle * v, random, 2100); }
    rub(out, off, 420, .020, .013, .14 * v, random, 1500);
    bubble(out, off + .026, 430 + 190 * random(), 1.3, .010, .045 * v);
    for (let i = 0, n = 2 + 3 * random() + 7 * puddle; i < n; i++) bubble(out, .05 + (.16 + .2 * puddle) * random() ** 1.3, 1250 + 1700 * random(), .25, .007 + .008 * random(), (.012 + .010 * puddle) * v * (.4 + random()));
  },
};

// Back and forth between hard walls, `room` metres of them (as high as it is there): a buzz in a corridor, one after another in a hall
function flutter(out, room, gain) {
  const gap = Math.floor(2 * room / 343 * SHOE_RATE);
  let lo = 0;
  for (let i = gap; i < out.length; i++) { lo += .55 * (out[i - gap] - lo); out[i] += gain * lo; }
}

// How much water stands on a wet floor at (x, z), 0..1: here and there a puddle, always the same ones, more of them by a pool (near: 0..1)
export function puddle(x, z, near = 0) {
  const n = .72 * vnoise(5311, x * .62, z * .62) + .28 * vnoise(5312, x * 1.9, z * 1.9);
  return Math.max(0, Math.min(1, (n - .66 + .14 * near) / .14));
}

// how long a buffer it needs
export function stepSeconds(kind, room = 3) {
  const f = floors[kind] || floors.hard;
  return (f.secs || .4) + (f.ring ? f.ring * Math.min(.85, .07 * room) : 0);
}

// o: { puddle (0..1: how much water there is where it comes down), room (m) }. Returns how much of it the room gets
export function footfall(out, kind, run, left, force, random = Math.random, o = {}) {
  const floor = floors[kind] || floors.hard, { soft } = floor;
  const pitch = (left ? .95 : 1.02) * (.93 + .14 * random());
  const roll = (run ? .028 : .056) * (.75 + .5 * random());
  function contact(at, weight, hz) {
    const v = weight * force, [f, decay, level] = floor.slap;
    ring(out, at, hz * pitch, .019, v * .087);
    ring(out, at + .003, 1.63 * hz * pitch, .013, v * .033);
    rub(out, at, soft ? 260 : 380, .002, .024, v * (soft ? .22 : .10), random);
    rub(out, at, f * pitch, soft ? .006 : .0006, decay, v * level, random);
    for (const [m, d, l] of floor.modes) ring(out, at + random() * .002, m * (.95 + .1 * random()), d, l * v);
  }
  contact(0, run ? .83 : 1, soft ? 76 : 99);
  contact(roll, (run ? .91 : .56) * (.8 + .4 * random()), 121);
  const [dragged, much] = floor.drag, slip = (.45 + random()) * much * force;
  rub(out, roll * .65, dragged, .009, .034, slip, random);
  rub(out, roll * 2 + random() * .055, dragged * 1.6, .012, .023, slip * .72, random);
  if (floor.grit) {
    const [n, from, more, secs, level] = floor.grit;
    for (let i = 0; i < n; i++) rub(out, random() ** 1.7 * secs * (run ? .6 : 1), from + more * random(), .0003, .001 + random() * .006, level * force * random(), random);
  }
  if (floor.after) AFTER[floor.after](out, force, (run ? .085 : .15) * (.85 + .3 * random()), random, o);
  if (floor.ring) flutter(out, Math.max(2.2, Math.min(12, o.room || 3)), .5 * floor.ring);
  // it ends at nothing, however short it was cut
  for (let i = 1, n = Math.min(out.length, SHOE_RATE * .06); i <= n; i++) out[out.length - i] *= (i - 1) / n;
  let peak = 0;
  for (const x of out) peak = Math.max(peak, Math.abs(x));
  if (peak > .8) for (let i = 0; i < out.length; i++) out[i] *= .8 / peak;
  return floor.send;
}
