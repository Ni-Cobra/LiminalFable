// What an aircraft sounds like, piece by piece, as samples: everything wreck-sound.js plays is made here, beforehand, a slice at a time, while somebody is
// still on their way to the gate. Pure. Nothing here is a filtered hiss called "metal": a thing that is struck rings at the pitches a thing of
// that size and stuff has, and for as long (`plastic`, `sheet`, `beam`, `hollow`: `knock`); a thing that is bent or dragged sticks and slips, so many
// times a second, and what it is fixed to answers (`slip`); a thing that gives pops, one fixing after another (`pop`); and air goes by (`air`).
//
// (A phone has nothing under 300 to 400 Hz to play it with: whatever is meant to be felt has something in the middle as well.)
export const RATE = 16000, DULL = 12000;   // (what has no top to it is made at the second)
const TAU = 2 * Math.PI, SLICE = 60000;   // (steps of arithmetic between two yields: about a third of a millisecond on a computer)

// ---- what things are made of: [Hz, seconds until it has gone to a third, how loud] for each of the pitches it has
const near = (r, by) => 1 + by * (2 * r() - 1);
const plastic = (f0, r, n = 9, d = .02) => Array.from({ length: n }, (_, k) => { const m = (1 + .62 * k + .09 * k * k) * near(r, .1); return [f0 * m, d / m ** .62, (.4 + .6 * r()) / (1 + .22 * k)]; });
const sheet = (f0, r, n = 16, d = .12) => Array.from({ length: n }, (_, k) => { const a = 1 + (k % 4), b = 1 + (k >> 2), m = (a * a + .43 * b * b) / 1.43 * near(r, .06); return [f0 * m, d * near(r, .3) / m ** .45, (.3 + .7 * r()) / (1 + .05 * m)]; });
const beam = (f0, r, d = .35) => [1, 1.58, 2.76, 3.3, 5.4, 6.1, 8.93, 13.3].map((m, k) => [f0 * m * near(r, .02), d / Math.sqrt(m), (.4 + .6 * r()) / (1 + .1 * k)]);
const hollow = (f0, r, d = .05) => [1, 1.44, 2.05, 2.9, 3.7, 5.2, 7.4].map((m, k) => [f0 * m * near(r, .05), d / m ** .7, (.5 + .5 * r()) / (1 + .3 * k)]);

// Something struck at `at` (s), v loud. click: how much of the blow itself is heard; tc: how short that is (a hard thing: .0004, a soft one: .004). round: x is a loop
function* knock(x, rate, at, v, modes, r, { click = .5, tc = .001, round = false } = {}) {
  const i0 = Math.floor(at * rate), N = x.length;
  let work = 0, sum = 0; for (const m of modes) sum += m[2];
  const put = (i, y) => { const j = i0 + i; if (j < N) x[j] += y; else if (round) x[j % N] += y; };
  const c = Math.floor(7 * tc * rate); let lp = 0;
  for (let i = 0; i < c; i++) { lp += .7 * ((2 * r() - 1) - lp); put(i, v * click * lp * Math.exp(-i / (tc * rate))); }
  for (const [f, d, a] of modes) {
    if (f > .46 * rate) continue;
    const n = Math.floor(6 * d * rate), w = TAU * f / rate, q = Math.exp(-1 / (d * rate)), b = 2 * q * Math.cos(w), k = q * q, g = 1.6 * v * a / sum / (1 + (f * tc * .7) ** 2);
    let y1 = 0, y2 = -Math.sin(w) / k * q; // (begins at nothing, with a slope)
    for (let i = 0; i < n; i++) { const y = b * y1 - k * y2; y2 = y1; y1 = y; const j = i0 + i; if (j < N) x[j] += g * y; else if (round) x[j % N] += g * y; else break; }
    if ((work += n) > SLICE) { work = 0; yield; }
  }
}
// Something that sticks and slips from `at` for `secs`: hz(u) times a second, amp(u) loud. rough: how uneven; hiss: how much of it is only grating; body: what answers;
// bare: how much of the friction itself is heard
function* slip(x, rate, at, secs, v, { hz, amp, rough = .08, hiss = .2, body = [], bare = .3 }, r) {
  const i0 = Math.floor(at * rate), n = Math.min(x.length - i0, Math.floor(secs * rate)), M = body.length;
  const b1 = new Float64Array(M), b2 = new Float64Array(M), y1 = new Float64Array(M), y2 = new Float64Array(M), g = new Float64Array(M); let sum = 0;
  body.forEach(([f, d, a], k) => { const q = Math.exp(-1 / (d * rate)); b1[k] = 2 * q * Math.cos(TAU * f / rate); b2[k] = q * q; g[k] = a * (1 - q * q) * .5; sum += a; });
  let p = r(), f = 0, a = 0, one = 1, jit = 1, e1 = 0, e2 = 0, work = 0;
  for (let i = 0; i < n; i++) {
    if (!(i & 31)) { const u = i / n; f = hz(u) / rate; a = v * amp(u) * Math.min(1, i / 90, (n - i) / 400); }
    p += f * jit; if (p >= 1) { p -= Math.floor(p); one = 1 + 3 * rough * (2 * r() - 1); jit = 1 + rough * (2 * r() - 1); }
    const e = one * (1 - 2 * p) * (1 - hiss) + hiss * 2 * (2 * r() - 1) * p; let y = bare * e;
    for (let k = 0; k < M; k++) { const z = g[k] * (e - e2) + b1[k] * y1[k] - b2[k] * y2[k]; y2[k] = y1[k]; y1[k] = z; y += 5 * z / Math.sqrt(M); }
    e2 = e1; e1 = e; x[i0 + i] += a * y;
    if ((work += 2 + M) > SLICE) { work = 0; yield; }
  }
}
// Air, through one band that moves: f(u) Hz, amp(u); wide: how broad (damping); low: everything under it as well
function* air(x, rate, at, secs, v, { f, amp, wide = .9, low = false }, r) {
  const i0 = Math.floor(at * rate), n = Math.min(x.length - i0, Math.floor(secs * rate)); let a = 0, b = 0, w = 0, k = 1, g = 0;
  for (let i = 0; i < n; i++) {
    if (!(i & 31)) { const u = i / n; w = Math.tan(Math.PI * Math.min(.45, f(u) / rate)); k = 1 / (1 + w * (w + wide)); g = v * amp(u) * Math.min(1, (n - i) / 300); }
    const c = 2 * r() - 1 - b, p = k * (a + w * c), q = b + w * p; a = 2 * p - a; b = 2 * q - b; x[i0 + i] += g * (low ? q : p);
    if (!(i % (SLICE >> 2))) yield;
  }
}
// the weight of a blow: from f0 down to f1, with the overtones a small loudspeaker makes of it
function* thump(x, rate, at, v, f0, f1, d, r, over = .5) {
  const i0 = Math.floor(at * rate), n = Math.min(x.length - i0, Math.floor(5 * d * rate)); let p = 0;
  for (let i = 0; i < n; i++) { const t = i / rate; p += (f1 + (f0 - f1) * Math.exp(-t / (.28 * d))) / rate; const s = Math.sin(TAU * p), e = Math.min(1, t / .003) * Math.exp(-t / d); x[i0 + i] += v * e * (s + over * Math.tanh(3 * s) * Math.exp(-t / (.3 * d))); if (!(i % (SLICE >> 2))) yield; }
}
// one fixing after another, faster and faster: at(k) .. each a crack, and the sheet it was in
function* pops(x, rate, from, n, gap, faster, v, f0, r) {
  let t = from;
  for (let k = 0; k < n; k++) {
    const u = k / n, m = sheet(f0 * (1 + .55 * u) * near(r, .05), r, 7, .03 + .02 * r());
    yield* knock(x, rate, t, v * (.35 + .65 * u) * (.55 + .45 * r()), m, r, { click: 1.6, tc: .0006 });
    t += gap * near(r, .35); gap = Math.max(.013, gap * faster);
  }
  return t;
}
// the cabin round it, while there is one: the wall, the other wall, the ceiling
const cabin = (x, rate) => { const a = Math.floor(.0043 * rate), b = Math.floor(.0104 * rate), c = Math.floor(.0171 * rate); for (let i = x.length - 1; i >= c; i--) x[i] += .3 * x[i - a] - .22 * x[i - b] + .14 * x[i - c]; };
const swell = (a, d) => (u) => (u < a ? u / a : ((1 - u) / (1 - a)) ** d);   // up until a, and away
// (what sticks and slips does not glide from note to note: it holds one, and leaps)
const leaps = (r, n, by) => { const p = Array.from({ length: n + 2 }, () => near(r, by)), at = Array.from({ length: n }, (_, k) => (k + .8 * r()) / n); return (u) => { let k = 0; while (k < n && at[k] <= u) k++; const w = k ? Math.min(1, (u - at[k - 1]) * 28) : 1, was = p[Math.max(0, k - 1)]; return was + (p[k] - was) * w; }; };
const wave = (r) => { const a = 6 * r(), b = 6 * r(), c = 2 + 3 * r(), d = 5 + 5 * r(); return (u) => .6 * Math.sin(a + c * TAU * u) + .4 * Math.sin(b + d * TAU * u); };

// ---- once: [name, how many of them, seconds, (x, r, right) => ..., { rate, two: left and right }]. In the order they are wanted in
const ONCE = [
  // the door, on its way: the arm of the hinge, the air it pushes ahead of it, the seal taking hold
  ['door', 1, 1.95, function* (x, r) {
    yield* slip(x, RATE, .08, 1.35, .5, { hz: (u) => 34 + 30 * u + 6 * Math.sin(17 * u), amp: (u) => .35 + .5 * Math.sin(3.1 * u) ** 2, rough: .22, hiss: .1, body: beam(190, r, .03), bare: .04 }, r);
    yield* air(x, RATE, .5, 1.4, .5, { f: (u) => 240 + 520 * u * u, amp: (u) => .8 * u ** 2.2, wide: 1.1 }, r);
    yield* slip(x, RATE, 1.42, .34, .35, { hz: (u) => 210 + 150 * u, amp: swell(.6, .7), rough: .12, hiss: .4, body: plastic(430, r, 5, .008), bare: .2 }, r);
    yield* knock(x, RATE, 1.76, .9, hollow(118, r, .09), r, { click: .25, tc: .004 }); cabin(x, RATE);
  }],
  // ... home: a hundred and fifty kilos against a frame; the lever round, its rods into their holes, one after another; and the last of the air shut out
  ['latch', 1, 1.5, function* (x, r) {
    yield* thump(x, RATE, 0, .8, 92, 46, .12, r); yield* knock(x, RATE, .002, 1, [...hollow(146, r, .08), ...plastic(420, r, 6)], r, { click: .6, tc: .003 });
    yield* slip(x, RATE, .3, .3, .28, { hz: (u) => 90 + 80 * u, amp: swell(.7, 1), rough: .2, hiss: .5, body: beam(520, r, .012), bare: .2 }, r);
    for (const [t, v, f] of [[.31, .3, 760], [.55, .85, 330], [.585, .6, 410], [.63, .5, 365], [.86, .75, 250]]) yield* knock(x, RATE, t, v, beam(f, r, .045), r, { click: .9, tc: .0012 });
    yield* thump(x, RATE, .55, .35, 110, 70, .05, r); yield* air(x, RATE, .6, .5, .12, { f: (u) => 3000 - 1900 * u, amp: swell(.05, 2.5) }, r); cabin(x, RATE);
  }],
  // the power changing over: a contactor under the floor, and another; everything that hummed stops
  ['relay', 1, .5, function* (x, r) { for (const [t, v, f] of [[0, 1, 240], [.012, .6, 610], [.13, .8, 270], [.139, .4, 700]]) yield* knock(x, RATE, t, v, beam(f, r, .022), r, { click: 1, tc: .0009 }); yield* thump(x, RATE, .001, .5, 130, 70, .035, r); cabin(x, RATE); }],
  // a joint of the concrete, under one pair of wheels: the tyre, the leg, and what of it comes up through the floor
  ['joint', 3, .42, function* (x, r) { yield* thump(x, RATE, 0, .5, 112 * near(r, .08), 56, .04, r, .9); yield* knock(x, RATE, .003, 1.3, [...hollow(225 * near(r, .1), r, .035), ...hollow(470 * near(r, .1), r, .02)], r, { click: .9, tc: .0016 }); yield* knock(x, RATE, .02 + .012 * r(), .6, plastic(760 * near(r, .1), r, 7, .012), r, { click: 1 }); }],
  // the legs hanging, and then the doors over them
  ['gear', 1, 2.3, function* (x, r) {
    yield* thump(x, RATE, 0, .7, 88, 44, .1, r); yield* knock(x, RATE, .003, .5, beam(170, r, .1), r, { tc: .003 });
    yield* slip(x, RATE, .25, 1.3, .22, { hz: (u) => 148 + 40 * u, amp: swell(.15, .4), rough: .03, hiss: .25, body: hollow(300, r, .02) }, r);
    yield* thump(x, RATE, 1.56, 1, 96, 40, .14, r); yield* knock(x, RATE, 1.562, .8, hollow(180, r, .1), r, { tc: .003 });
  }],
  // a blind let go: up its track, and the stop at the top, twice
  ['blind', 4, .5, function* (x, r) {
    const d = .075 + .06 * r(), f = 1250 * near(r, .15);
    yield* slip(x, RATE, .004, d, .6, { hz: (u) => 130 + 520 * u, amp: (u) => .25 + .75 * u, rough: .15, hiss: .55, body: plastic(f, r, 6, .004), bare: .35 }, r);
    yield* knock(x, RATE, d, 1.1, plastic(520 * near(r, .15), r, 10, .016), r, { click: 1.3, tc: .0007 }); yield* knock(x, RATE, d + .035 + .03 * r(), .4, plastic(640, r, 8, .012), r, { click: 1.2, tc: .0006 }); yield* knock(x, RATE, d + .1 + .04 * r(), .13, plastic(700, r, 6), r); cabin(x, RATE);
  }],
  // a card, or a cloth: it slaps about in the air and is gone
  ['paper', 3, .55, function* (x, r) { let t = .01; const n = 5 + Math.floor(5 * r()), hz = 21 + 14 * r(); for (let k = 0; k < n; k++, t += near(r, .3) / hz) yield* air(x, RATE, t, .035 + .02 * r(), (1 - .6 * k / n) * (.4 + .6 * r()), { f: () => 1500 + 1900 * r(), amp: swell(.12, 2), wide: 1.3 }, r); }],
  ['cup', 2, .6, function* (x, r) { const f = 640 * near(r, .2); let t = 0; for (let k = 0; k < 5; k++, t += (.13 - .02 * k) * near(r, .3)) yield* knock(x, RATE, t, .9 * .72 ** k, plastic(f * near(r, .05), r, 6, .018), r, { click: .7 }); cabin(x, RATE); }],
  // the lid of a locker: its catch, the end of its hinge, once more, and off
  ['lid', 4, .95, function* (x, r) {
    const f = 172 * near(r, .16), t = .07 + .05 * r();
    yield* knock(x, RATE, 0, .5, beam(1150 * near(r, .15), r, .014), r, { click: 1.2, tc: .0006 });
    yield* knock(x, RATE, t, 1.2, [...hollow(f, r, .07), ...plastic(480, r, 7)], r, { click: .8, tc: .0016 });
    if (r() < .7) yield* knock(x, RATE, t + .11 + .07 * r(), .8, [...hollow(f * 1.04, r, .06), ...plastic(520, r, 6)], r, { click: .9, tc: .0014 });
    const o = t + .26 + .1 * r(); yield* knock(x, RATE, o, .7, plastic(760, r, 8, .012), r, { click: 1.7, tc: .0008 }); yield* air(x, RATE, o, .45, .45, { f: (u) => 1300 - 800 * u, amp: (u) => swell(.1, 2)(u) * (.55 + .45 * Math.sin(70 * u)) }, r); cabin(x, RATE);
  }],
  // a sheet of plastic, a metre of it: it whitens, it goes across, and what is left of it flaps
  ['plastic', 5, 1.05, function* (x, r) {
    const t = .14 + .16 * r(), n = 7 + Math.floor(8 * r()), f = 250 * near(r, .3);
    for (let k = 0; k < n; k++) yield* knock(x, RATE, t * (1 - (1 - k / n) ** 1.7), .1 + .3 * (k / n) * r(), plastic(1100 * near(r, .3), r, 4, .006), r, { click: 1.6, tc: .0004 });
    yield* knock(x, RATE, t, 1.3, [...plastic(f, r, 12, .034), ...plastic(f * 4.1, r, 6, .008)], r, { click: 1.6, tc: .0011 });
    if (r() < .6) yield* knock(x, RATE, t + .03 + .06 * r(), .8, plastic(f * 1.5, r, 10, .02), r, { click: 1.8, tc: .0007 });
    const hz = 13 + 13 * r(); for (let q = t + .12, k = 0; q < .9; q += near(r, .35) / hz, k++) yield* knock(x, RATE, q, .42 * .8 ** k * (.4 + .6 * r()), plastic(f * 1.25 * near(r, .06), r, 7, .014), r, { click: 1 }); cabin(x, RATE);
  }],
  // a line of rivets, like a zip
  ['zip', 5, 1.25, function* (x, r) { const f = 330 * near(r, .3), t = yield* pops(x, RATE, 0, 9 + Math.floor(13 * r()), .1 + .06 * r(), .87 + .05 * r(), 1, f, r); yield* knock(x, RATE, Math.min(1, t), 1, sheet(f * .62, r, 14, .09), r, { click: 1.2 }); }],
  // sheet metal, some metres of it: it goes a tooth at a time, more and more of them, until that is a note, and the note is a shriek; the whole sheet wobbles behind it
  ['tear', 5, 2.1, function* (x, r) {
    const f = 330 + 240 * r(), top = 1.9 + 1.5 * r(), w = wave(r), cry = leaps(r, 5 + Math.floor(5 * r()), .3), long = 1.05 + .5 * r(), wob = 7 + 6 * r(), body = [...sheet(f * .7, r, 5, .012), ...sheet(f * 2.6, r, 4, .005)];
    yield* pops(x, RATE, 0, 5, .07, .8, .5, f, r);
    yield* slip(x, RATE, .1, long, .8, { hz: (u) => 38 + (f * top - 38) * u ** 1.6 * (1 + .1 * w(u)), amp: (u) => (.3 + .7 * u) * (.72 + .28 * w(1.7 * u)), rough: .14, hiss: .35, body, bare: .4 }, r);
    yield* slip(x, RATE, .1 + .45 * long, .62 * long, .9, { hz: (u) => f * top * (1.25 + .35 * u) * cry(u) * (1 + .02 * w(3 * u)), amp: (u) => swell(.55, 1.3)(u) * (.6 + .4 * w(2.3 * u + .3)), rough: .012, hiss: .07, body: sheet(f * 2.1, r, 6, .004), bare: .8 }, r);
    const t = .1 + long; yield* knock(x, RATE, t, 1.3, sheet(88 * near(r, .15), r, 15, .16), r, { click: 1.1, tc: .0016 });
    yield* air(x, RATE, t, .75, .8, { f: (u) => 1100 - 650 * u, amp: (u) => (1 - u) ** 2 * (.5 + .5 * Math.sin(TAU * wob * u) ** 2), wide: 1.2 }, r);
  }],
  // a whole locker off its frame: the fixings, the box of it, what it drags over
  ['locker', 3, 1.5, function* (x, r) {
    const f = 104 * near(r, .12); yield* slip(x, RATE, 0, .34, .4, { hz: (u) => 60 + 190 * u, amp: (u) => u, rough: .2, hiss: .3, body: hollow(f * 2.2, r, .02), bare: .2 }, r);
    for (const t of [.3, .345 + .03 * r(), .43]) yield* knock(x, RATE, t, .6, beam(620 * near(r, .2), r, .03), r, { click: 1.7, tc: .0006 });
    yield* knock(x, RATE, .44, 1.3, [...hollow(f, r, .11), ...plastic(330, r, 9, .03)], r, { click: .8, tc: .002 }); yield* thump(x, RATE, .44, .5, 100, 58, .08, r);
    for (let k = 0, t = .56; k < 5; k++, t += .06 + .11 * r()) yield* knock(x, RATE, t, .6 * .75 ** k, hollow(f * near(r, .12) * 1.5, r, .04), r, { click: .9 });
  }],
  // a row of three: the rail under it is bent up, with a groan, until the bolts go; and it is only cloth and pipes
  ['seat', 3, 1.7, function* (x, r) {
    const f = 74 + 34 * r(), w = wave(r); yield* slip(x, RATE, 0, .82, .8, { hz: (u) => f * (1 + .75 * u * u + .05 * w(u)), amp: (u) => (.2 + .8 * u) * (.75 + .25 * w(u)), rough: .06, hiss: .14, body: beam(f * 3.1, r, .035), bare: .1 }, r);
    for (const t of [.78, .815 + .02 * r(), .87 + .03 * r()]) yield* knock(x, RATE, t, .9, beam(480 * near(r, .3), r, .07), r, { click: 1.6, tc: .0007 });
    yield* thump(x, RATE, .85, .6, 120, 62, .06, r); yield* air(x, RATE, .84, .35, .5, { f: (u) => 420 - 200 * u, amp: swell(.05, 2), wide: 1.4 }, r);
    for (let k = 0; k < 5; k++) yield* knock(x, RATE, .97 + .6 * r() ** 1.5, .3 * r(), beam(870 * near(r, .35), r, .05), r, { click: .8 });
  }],
  // the frame of it straining: slow, low, more than one of them; and it says what comes next
  ['groan', 5, 2.4, function* (x, r) {
    const f = 46 + 44 * r(), w = wave(r), z = wave(r), body = [...hollow(210 * near(r, .25), r, .05), ...beam(390 * near(r, .3), r, .05)];
    yield* slip(x, DULL, 0, 2.3, .9, { hz: (u) => f * (1 + .5 * u + .13 * w(u)), amp: (u) => (.12 + .88 * u ** 1.4) * (.62 + .38 * z(u)), rough: .05, hiss: .12, body, bare: .1 }, r);
    yield* slip(x, DULL, .7 + .4 * r(), 1.1, .5, { hz: (u) => f * 3.02 * (1 + .35 * u + .1 * z(u)), amp: (u) => swell(.8, .8)(u) * (.6 + .4 * w(2 * u)), rough: .04, hiss: .1, body: sheet(520, r, 6, .03), bare: .12 }, r);
    for (let k = 0; k < 7; k++) yield* knock(x, DULL, 2.3 * (.25 + .75 * Math.sqrt(r())), .25 + .3 * r(), beam(560 * near(r, .4), r, .04), r, { click: 1.4, tc: .0006 });
  }, { rate: DULL }],
  // a door blown out of its frame with the weight of the air behind it
  ['blown', 2, 1.5, function* (x, r) {
    yield* knock(x, RATE, 0, 1.6, [...hollow(122 * near(r, .1), r, .1), ...plastic(390, r, 9, .03)], r, { click: 2.2, tc: .0022 }); yield* thump(x, RATE, 0, 1, 130, 44, .13, r, .8);
    yield* air(x, RATE, .004, 1.2, 1.7, { f: (u) => 1900 * (1 - u) ** 2 + 260, amp: (u) => (1 - u) ** 3, wide: 1.3 }, r);
    for (let k = 0, t = .05; k < 6; k++, t += .04 + .1 * r()) yield* knock(x, RATE, t, .6 * .8 ** k, beam(420 * near(r, .4), r, .08), r, { click: 1.2 });
  }],
  // some metres of the hull at once: a blow in the chest; then what was outside is inside
  ['boom', 3, 3.1, function* (x, r, y) {
    yield* thump(x, RATE, 0, 1.5, 96, 31, .34, r, .9); y.set(x);
    for (const [c, o] of [[x, 0], [y, .004]]) {
      yield* air(c, RATE, o, 2.9, 3.1, { f: (u) => 130 + 2500 * Math.exp(-u * 15), amp: (u) => Math.exp(-u * 3.6) * (.8 + .4 * r()), wide: 1.2, low: true }, r);
      yield* knock(c, RATE, o, 1.7, sheet(66 * near(r, .1), r, 16, .3), r, { click: 2, tc: .004 });
      yield* pops(c, RATE, .05 + .05 * r(), 15, .05, .93, .5, 360 * near(r, .2), r);
      for (let k = 0; k < 13; k++) yield* knock(c, RATE, .08 + 1.7 * r() ** 1.6, .6 * r() ** 1.5, r() < .5 ? beam(260 * near(r, .5), r, .13) : plastic(420 * near(r, .5), r, 7, .03), r, { click: 1.3 });
    }
    yield* slip(x, RATE, .35 + .2 * r(), 1.1, .5, { hz: (u) => 520 - 270 * u, amp: swell(.2, 1.3), rough: .1, hiss: .4, body: sheet(240, r, 7, .03) }, r); yield* slip(y, RATE, .5 + .2 * r(), 1.2, .5, { hz: (u) => 380 - 170 * u, amp: swell(.2, 1.3), rough: .12, hiss: .4, body: sheet(200, r, 7, .03) }, r);
  }, { two: true }],
  // a rib of it, or a beam of the floor: struck, and it rings like what it is, some metres of it
  ['beam', 4, 1.3, function* (x, r) { const f = 205 * near(r, .35); yield* knock(x, RATE, 0, .5, beam(690, r, .02), r, { click: 2, tc: .0006 }); yield* knock(x, RATE, .03 + .03 * r(), 1.2, beam(f, r, .2), r, { click: 1, tc: .0012 }); yield* thump(x, RATE, .03, .5, 105, 60, .06, r); if (r() < .6) yield* knock(x, RATE, .2 + .2 * r(), .5, beam(f * 1.03, r, .16), r, { click: 1 }); }],
  // something large going by, end over end
  ['pass', 4, 1.3, function* (x, r) { const beat = 5 + 5 * r(), at = .4, k = 11 + 6 * r(); for (const [f0, v, wide] of [[1050, 1.5, .8], [360, 1.7, .9]]) yield* air(x, RATE, 0, 1.3, v, { f: (u) => f0 * (1.35 - .75 / (1 + Math.exp(-(u - at) * k))), amp: (u) => Math.exp(-(((u - at) / (u < at ? .14 : .24)) ** 2)) * (.62 + .38 * Math.sin(TAU * beat * u)), wide }, r); }],
  // an engine that has swallowed something
  ['surge', 1, 1.3, function* (x, r) { for (const [t, v] of [[0, 1], [.17, .85], [.33, .7], [.62, .5]]) { yield* thump(x, RATE, t, v, 118, 48, .07, r, .9); yield* air(x, RATE, t, .3, 2.4 * v, { f: (u) => 1000 * (1 - u) ** 2 + 150, amp: (u) => (1 - u) ** 3, wide: 1.2, low: true }, r); } }],
];

// ---- that go round for ever: [name, how many, seconds, the same, the same]
const wander = (n, points, r) => { const p = Array.from({ length: points }, r), out = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / n * points, j = Math.floor(t), f = t - j; out[i] = p[j] + (p[(j + 1) % points] - p[j]) * f * f * (3 - 2 * f); } return out; };
function* band(n, rate, lo, hi, r) {
  const w = new Float32Array(n); for (let i = 0; i < n; i++) w[i] = 2 * r() - 1; yield;
  const out = new Float32Array(n), a = 1 - Math.exp(-TAU * hi / rate), b = 1 - Math.exp(-TAU * lo / rate); let x = 0, y = 0, z = 0;
  for (let i = -3000; i < n; i++) { const v = w[(i + n) % n]; x += a * (v - x); y += a * (x - y); z += b * (y - z); if (i >= 0) out[i] = y - z; if (!(i % (SLICE >> 2))) yield; } return out;
}
const side = (p) => [Math.cos((p + 1) * Math.PI / 4), Math.sin((p + 1) * Math.PI / 4)];
const LOOPS = [
  // the fan, as it is heard at full speed (86 turns a second): its blades, and the smaller wheels behind it
  ['whine', 1, 2, function* (x) { for (const [f, v] of [[2580, 1], [2582.5, .7], [1836, .5], [3441.5, .42], [3444, .3], [917.5, .22], [4391, .16]]) { const w = TAU * f / RATE; for (let i = 0; i < x.length; i++) x[i] += v * Math.sin(w * i); yield; } }],
  // and its buzz: at full speed the tips are faster than sound, every blade a little differently, and it is all the notes of one turn. (Each engine its own)
  ['saw', 2, .5, function* (x, r) { for (let h = 2; h < 34; h++) { const w = TAU * 86 * h / RATE, v = (.15 + r() ** 1.5) * Math.exp(-(((h - 11) / 9) ** 2)), p = 1.3 * r(); for (let i = 0; i < x.length; i++) x[i] += v * Math.sin(w * i + p); if (!(h & 3)) yield; } }],
  // the lockers: each lid chatters at its own speed, for a while, and leaves off
  ['lids', 1, 3.7, function* (x, r, y) {
    for (let k = 0; k < 10; k++) {
      const [l, m] = side(1.7 * r() - .85), f = 290 + 420 * r(), hz = 8 + 9 * r(), from = 3.7 * r(), long = .7 + 1.5 * r(), v = .35 + .65 * r(), mode = plastic(f, r, 6, .013);
      for (let t = 0; t < long; t += near(r, .22) / hz) { const a = v * Math.sin(Math.PI * t / long) * (.3 + .7 * r()); if (r() < .12) continue; for (const [c, g] of [[x, l], [y, m]]) yield* knock(c, RATE, from + t, a * g, mode, r, { click: .8, tc: .0009, round: true }); }
      yield;
    }
  }, { two: true }],
  // the galley: spoons in their drawer, a pot, trays in their runners, a trolley against its latch
  ['galley', 1, 4.3, function* (x, r) {
    const things = [...Array.from({ length: 6 }, () => [beam(1500 + 1500 * r(), r, .05).slice(0, 4), .3, .0004]), [sheet(410, r, 9, .05), .55, .0008], [sheet(560, r, 9, .04), .5, .0008], [hollow(255, r, .05), 1, .0015], [hollow(300, r, .04), .8, .0013]];
    for (let g = 0; g < 17; g++) { const from = 4.3 * (g + r()) / 17, n = 3 + Math.floor(9 * r() ** 1.5), hz = 13 + 11 * r(); for (let k = 0; k < n; k++) { const [m, v, tc] = things[Math.floor(things.length * r())]; yield* knock(x, RATE, from + (k + .6 * r()) / hz, v * (.2 + .8 * r()) * (1 - .6 * k / n), m, r, { click: .5, tc, round: true }); } yield; }
  }],
  // plastic against plastic, all along both sides, and the frames of the seats
  ['squeaks', 1, 5.1, function* (x, r, y) {
    for (let k = 0; k < 17; k++) {
      const [l, m] = side(1.8 * r() - .9), low = r() < .4, d = .07 + .3 * r() ** 1.6, at = (k + .8 * r()) * 5.1 / 17, f = low ? 95 + 90 * r() : 330 + 560 * r(), w = wave(r), s = new Float32Array(Math.floor(d * RATE));
      yield* slip(s, RATE, 0, d, 1, { hz: (u) => f * (1 + .3 * w(u * .4) + .25 * u), amp: swell(.35, 1), rough: .05, hiss: .2, body: low ? beam(420, r, .012) : plastic(780 * near(r, .3), r, 5, .006), bare: .25 }, r);
      const i0 = Math.floor(at * RATE), v = (low ? .7 : .5) * (.35 + .65 * r()); for (let i = 0; i < s.length; i++) { const j = (i0 + i) % x.length; x[j] += l * v * s[i]; y[j] += m * v * s[i]; }
    }
  }, { two: true }],
  // what blows in: it beats, a dozen blows a second and no two alike, on either ear by itself, from the chest up to the top
  ['gale', 1, 4.6, function* (x, r, y) {
    const n = x.length, gust = wander(n, 7, r);
    for (const c of [x, y]) {
      const low = yield* band(n, DULL, 38, 170, r), mid = yield* band(n, DULL, 230, 1300, r), top = yield* band(n, DULL, 1300, 4600, r), beat = wander(n, 61, r), fine = wander(n, 190, r); yield;
      for (let i = 0; i < n; i++) { const g = .45 + .8 * gust[i], b = beat[i] ** 2.2; c[i] = g * (3.4 * low[i] * (.12 + 1.5 * b) + 1.5 * mid[i] * (.25 + 1.1 * b * (.5 + fine[i])) + .75 * top[i] * (.2 + .9 * gust[i] * fine[i])); } yield;
    }
  }, { two: true, rate: DULL }],
  // over the edge of a small hole: a note that cannot make up its mind, and its octave
  ['whistle', 1, 5.3, function* (x, r) {
    const n = x.length, pitch = wander(n, 13, r), flick = wander(n, 80, r), on = wander(n, 17, r);
    for (const [m, v, q] of [[1, 1, .018], [2.01, .3, .03], [1.27, .35, .03]]) { let a = 0, b = 0, w = 0; for (let i = -4000; i < n; i++) { const j = (i + n) % n; if (!(i & 15)) w = 2 * Math.sin(Math.PI * m * (820 + 620 * pitch[j] + 50 * flick[j]) / RATE); a += w * b; b += w * ((2 * r() - 1) - a - q * b); if (i >= 0) x[i] += v * b * (.15 + on[i]) * (.6 + .5 * flick[i]); if (!(i % (SLICE >> 2))) yield; } }
  }],
];
// (`band` and `wander` come round by themselves; a note out of noise does not, and is led over its joint)
const seam = (x, m) => { const n = x.length; for (let i = 0; i < m; i++) { const u = i / m; x[n - m + i] = x[n - m + i] * Math.cos(u * Math.PI / 2) + x[Math.max(0, m - 1 - i)] * Math.sin(u * Math.PI / 2); } };

// All of it: yields between slices, and { name, data: [left, right] or [one], rate, loop } for each that is done. Every one is as loud as every other
// at its loudest (over 30 ms), and nothing in it is over 1
export function* makings(rnd = Math.random) {
  for (const [list, loop] of [[ONCE.slice(0, 5), false], [LOOPS, true], [ONCE.slice(5), false]]) for (const [name, count, secs, fill, { rate = RATE, two = false } = {}] of list) for (let k = 0; k < count; k++) {
    const n = Math.floor(secs * rate), data = two ? [new Float32Array(n), new Float32Array(n)] : [new Float32Array(n)];
    yield* fill(data[0], rnd, data[1]); yield;
    if (name === 'whistle') seam(data[0], 900);
    const w = Math.floor(.03 * rate); let most = 1e-9; for (const d of data) for (let i = 0; i + w <= n; i += w) { let s = 0; for (let j = i; j < i + w; j++) s += d[j] * d[j]; most = Math.max(most, s / w); }
    yield;
    const g = (loop ? .26 : .34) / Math.sqrt(most), end = loop ? 0 : Math.floor(.05 * rate);
    for (const d of data) { for (let i = 0; i < n; i++) { const v = g * d[i] * (i >= n - end ? (n - i) / end : 1); d[i] = Math.abs(v) < .5 ? v : Math.sign(v) * (.5 + .48 * Math.tanh((Math.abs(v) - .5) / .48)); } yield; }
    yield { name, data, rate, loop };
  }
}
