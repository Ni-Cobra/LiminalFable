// Final fit-out after walls and lights have been resolved. All decisions use absolute
// cells, including at a seam. A whole assembly belongs to the block under its centre.
import { B, CELL, LAYER, SIDES, basis } from './genlib.js';
import { groundOf } from './relief.js';
import { frand, hash, makeRng } from './rng.js';
import { model, BALLS } from './models.js';
import { rotation, compose, loose, GIVES, GIVING, HEAD } from './props.js';
import { WHOLE, PROP_FLOATS, boundsOf } from './crafted.js';
import { columnHolds, wallSpan, rungs, ladderLow, LADDER } from './holds.js';
import { roofParts, roofAt } from './stadium-roof.js';

const PI = Math.PI, pair = [-1, 1];
const ROOF = 6;   // (the estate's roof tiles)
const metal = 2, ink = 0x252728, nickel = 0xb5b7b3, porcelain = 0xdcd9c9;
const RAKE = Math.atan(.4);   // (how steep level 0's stairs are)
const linear = Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2);
const normals = [PI / 2, -PI / 2, 0, PI];
// Position, size, orientation (xyzw), finish, baked light and incident light.
export const INSTANCE_FLOATS = 22;

// Put the largest silhouettes first. At a distance the renderer can drop the
// tail of a batch without another draw call or a second copy of the geometry.
// (`big`, `fair`: the face area, m2, of what is still drawn far away and in the middle distance)
// `part`: (x, y, z) -> 0..PARTS - 1, which part of its cube a thing is in (the holds of the gym): then each tier is in that order, and
// `order`: gets where each of them has ended up
// counts also has where each of the stretches starts (instances.js, `close`).
export const ACROSS = 4, PARTS = ACROSS ** 3;   // the gym's cubes, for its holds: pieces of 6 m
export function batch(parts, counts, big = .23, fair = .022, part = null, order = null) {
  const n = parts.length / INSTANCE_FLOATS, tier = new Uint8Array(n), E = part ? PARTS : 1, sizes = new Array(3 * E).fill(0);
  for (let j = 0, i = 0; j < n; j++, i += INSTANCE_FLOATS) {
    const w = parts[i + 3], h = parts[i + 4], d = parts[i + 5];
    const area = w * h + h * d + d * w;
    // Keep thin legs, stanchions and suspension rods under the silhouettes.
    const support = !part && w >= .02 && h > 1.4 * w && (h > .3 || (w === d && h >= .12));
    tier[j] = (area > big || parts[i + 13] === 6 || support ? 0 : area > fair ? 1 : 2) * E + (part ? part(parts[i], parts[i + 1], parts[i + 2]) : 0);
    sizes[tier[j]]++;
  }
  const data = new Float32Array(parts.length), offsets = [0];
  for (const s of sizes) offsets.push(offsets.at(-1) + s);
  counts.push(part ? [n, offsets[2 * E], offsets[E], offsets.slice()] : [n, offsets[2], offsets[1]]);
  for (let j = 0; j < n; j++) {
    const start = offsets[tier[j]]++ * INSTANCE_FLOATS;
    if (order) order.push(start / INSTANCE_FLOATS);
    for (let k = 0; k < INSTANCE_FLOATS; k++) data[start + k] = parts[j * INSTANCE_FLOATS + k];
  }
  return data;
}

export function fitOut(world, reg, bi, bj, lighting, roof = null) {
  const { w: stride, x0, z0, F, C, wat, emi, dd } = reg;
  const spaces = [reg, ...(reg.decks || [])];
  // the space of cell i whose floor is at height y (a piece of furniture stands on it)
  const spaceAt = (i, y) => { for (let k = 1; k < spaces.length; k++) if (Math.abs(spaces[k].F[i] - y) < .01) return k; return 0; };
  const { seed } = world, { cfg } = world, { fit } = cfg, bx = bi * B, bz = bj * B;
  // The diffuser sits inside the frame. The mesher lifts the luminous face by
  // the same amount, leaving the collision ceiling and the light source alone.
  const inset = fit.sunk || 0;
  const boxes = [], rods = [], glass = [], leaves = [], holds = [], balls = [];
  const props = [], crafts = [];   // the crafted ones (crafted.js): PROP_FLOATS each, and the keys of those there are
  let px, py, pz, yaw, co, si, light;
  const origin = (x, y, z, angle, i, k) => {
    px = x; py = y; pz = z; yaw = angle; co = Math.cos(yaw); si = Math.sin(yaw);
    light = lighting(i, k);
  };
  // Things too long for one light (an escalator, a coping): `graded` has every part of them take its light from where it
  // stands, and one longer than a metre or so is lit from the one end to the other. How much more light there is at the end of its longest side
  // than in the middle goes with the finish, as a fraction (materials.js). `graded`: how much darker it is made at the ends of the thing
  let graded = null;
  const near = (x, y, z) => {
    const u = Math.floor(x / CELL) - bx, v = Math.floor(z / CELL) - bz;
    if (u < -7 || v < -7 || u >= B + 7 || v >= B + 7) return null;
    const i = u + bx - x0 + (v + bz - z0) * stride, k = spaces.findIndex((s) => s.F[i] <= y + .3 && s.C[i] >= y - .1);
    return k < 0 ? null : lighting(i, k);
  };
  const grade = (at, u, w, h, d, q) => {
    const long = Math.max(w, h, d), k = w === long ? 0 : h === long ? 1 : 2, [a, b, c, e] = q;
    const dim = (t) => { const s = Math.max(0, Math.min(1, t / graded.w + .5)); return graded.dim[0] * (1 - s) + graded.dim[1] * s; };
    // the way its longest side points
    const v = k === 0 ? [1 - 2 * (b * b + c * c), 0, 2 * (a * c - b * e)] : k === 1 ? [2 * (a * b - c * e), 0, 2 * (b * c + a * e)] : [2 * (a * c + b * e), 0, 1 - 2 * (a * a + b * b)];
    const s = long / 2 - .1, flat = Math.hypot(v[0], v[2]) * long, up = (v[0] * co - v[2] * si) * s;
    const y = at[1] + .4, A = flat > 1.2 && near(at[0] - v[0] * s, y, at[2] - v[2] * s), Z = A && near(at[0] + v[0] * s, y, at[2] + v[2] * s);
    if (!Z) return [(near(at[0], y, at[2]) || light).map((l, n) => (n < 4 ? l * dim(u) : l)), 0];
    const da = dim(u - up), dz = dim(u + up), lum = (l) => l[0] + l[1] + l[2] + l[3], p = lum(A) * da, r = lum(Z) * dz;
    return [A.map((l, n) => (n < 4 ? (l * da + Z[n] * dz) / 2 : (l + Z[n]) / 2)), p + r > 1e-5 ? Math.max(-.95, Math.min(.95, (r - p) / (p + r))) * .45 : 0];
  };
  // how much more light there is a metre further along x and z of a big thing at (x, z), against what there is in its middle
  const slant = (X, Y, Z, key) => {
    const b = boundsOf(key), out = [0, 0, 0], lum = (l) => l && l[0] + l[1] + l[2] + l[3], m = lum(light); if (!(m > 1e-4)) return out;
    for (const [k, r, s, c] of [[0, Math.max(-b[0], b[3]), -si, co], [2, Math.max(-b[2], b[5]), co, si]]) if (r > .45) { const a = lum(near(X + c * r, Y + .4, Z + s * r)), z = lum(near(X - c * r, Y + .4, Z - s * r)); if (a != null && z != null) out[k] = Math.max(-.7, Math.min(.7, (a - z) / (2 * m))) / r; }
    return out;
  };
  // (h, color: its two colours; d: a number of its own; mat: which it is. props.js and the wrappers here turn and move it as they do a box)
  const whole = (x, y, z, scale, b, own, a, key, q) => {
    const at = [px + co * x + si * z, py + y, pz + co * z - si * x], tint = (c) => [linear[c >> 16], linear[c >> 8 & 255], linear[c & 255]]; let k = crafts.indexOf(key); if (k < 0) k = crafts.push(key) - 1;
    const flat = q[0] ** 2 + q[2] ** 2 < 1e-6 && Math.abs(at[1] - py) < .02;
    props.push(...at, ...q, scale, k, ...tint(a), ...tint(b), own, ...light, ...slant(...at, key), flat ? 1 : 0);
  };
  const emit = (x, y, z, w, h, d, color, mat = 0, turn = 0, pitch = 0, round = false, local) => {
    if (round === WHOLE) { whole(x, y, z, w, h, d, color, mat, local ? compose(rotation(yaw), local) : rotation(yaw + turn, pitch)); return; }
    // (paint on the floor and netting are drawn with the glass: you see what is behind them)
    const target = mat === 5 || mat === 8 || mat === 9 || mat === 27 ? glass : mat === 6 ? leaves : round === 2 ? balls : round ? rods : boxes;
    const q = local ? compose(rotation(yaw), local) : rotation(yaw + turn, pitch);
    const at = [px + co * x + si * z, py + y, pz + co * z - si * x];
    let l = light;
    if (graded) { const g = grade(at, x, w, h, d, q); l = g[0]; mat += g[1]; }
    target.push(...at, w, h, d,
      q[0], q[1], q[2], q[3], linear[color >> 16], linear[color >> 8 & 255], linear[color & 255], mat,
      l[0], l[1], l[2], l[3], l[4], l[5], l[6], l[7]);
  };
  // Something that gives when it is walked into (props.js GIVES): whatever `make` puts there. (x, z, width, depth: the cells it is solid in, if any)
  const loosened = [], far = () => [...[boxes, rods, balls].map((a) => a.length / INSTANCE_FLOATS), props.length / PROP_FLOATS];
  const gives = (name, make, at = [px, py, pz, yaw], solid = null, size = null) => {
    const g = GIVES[name], from = far();
    make();
    if (!g) return;
    const to = far(), [w, d] = size || solid?.slice(4) || [.5, .5], half = g.half || [w / 2 - .06, d / 2 - .06];
    loosened.push([GIVING.indexOf(name), ...at, half[0], half[1], ...(solid ? solid.slice(0, 4) : [0, 0, 0, 0]), solid ? solid[6] : 0, solid ? solid[7] : 0, from, to]);
  };
  // the same for a small thing standing on the floor of its own. False if there is no room for it
  const standing = (name, w, d, h, u, v, turn, r) => {
    const X = px + co * u + si * v, Z = pz + co * v - si * u, i = Math.floor(X / CELL) - x0 + (Math.floor(Z / CELL) - z0) * stride, k = spaceAt(i, py);
    if (Math.abs(spaces[k].F[i] - py) > .01 || wat[i] > py || occupied.has(i) || reg.props.some((p) => X > p.x * CELL - .1 && X < (p.x + p.w) * CELL + .1 && Z > p.z * CELL - .1 && Z < (p.z + p.d) * CELL + .1)) return false;
    const c = [px, pz, yaw, co, si, light];
    origin(X, py, Z, yaw + turn, i, k);
    gives(name, () => model(name, w, d, h, r, emit));
    [px, pz, yaw, co, si, light] = c;
    return true;
  };
  const tube = (x, y, z, radius, length, pitch = 0, turn = 0, color = nickel) =>
    emit(x, y, z, radius * 2, length, radius * 2, color, metal, turn, pitch, true);

  const occupied = new Set();
  for (const p of reg.props) {
    const x = p.x + p.w / 2, z = p.z + p.d / 2, side = Math.abs(Math.sin(p.yaw)) > .5;
    const i = Math.floor(x) - x0 + (Math.floor(z) - z0) * stride;
    const owned = x >= bx && x < bx + B && z >= bz && z < bz + B;
    if (owned) {
      origin(x * CELL, p.y, z * CELL, p.yaw, i, spaceAt(i, p.y + p.h));
      if (p.light) light = p.light;
      const width = side ? p.d : p.w, depth = side ? p.w : p.d;
      const rng = makeRng(hash(seed, p.x, p.z, p.y * 10));
      if (p.floor == null) { graded = { w: width * CELL, dim: p.dim || [1, 1] }; const make = () => model(p.name, width * CELL, depth * CELL, p.h, rng, emit); if (GIVES[p.name]) { graded = null; gives(p.name, make, undefined, null, [width * CELL, depth * CELL]); } else make(); graded = null; }
      else {
        // Sample along the supporting row so a long run of drawers or
        // shelves can pass from one pool of light into another.
        const row = [];
        for (let t = 0; t < width; t++) {
          const dx = t + .5 - width / 2;
          const j = Math.floor(x + co * dx) - x0 + (Math.floor(z - si * dx) - z0) * stride;
          row.push(lighting(j, spaceAt(j, p.y + p.h), p.y));
        }
        const part = (u, ...rest) => {
          light = row[Math.max(0, Math.min(width - 1, Math.floor(u / CELL + width / 2)))];
          emit(u, ...rest);
        };
        if (p.name === 'chair') {
          // A swivel chair can face any direction within its square plinth.
          yaw += rng.range(-PI, PI);
          co = Math.cos(yaw); si = Math.sin(yaw);
        }
        gives(p.name, () => model(p.name, width * CELL, depth * CELL, p.h, rng, part), [px, py, pz, yaw], [p.x, p.z, p.w, p.d, width * CELL, depth * CELL, p.h, p.floor]);
        const about = (n, name, w, d, h, far) => { for (; n > 0; n--) { const a = rng.range(-PI, PI); standing(name, w, d, h, far * Math.sin(a) * rng.range(.75, 1.2) * width * CELL / 2, far * Math.cos(a) * rng.range(.75, 1.2) * depth * CELL / 2, rng.range(-PI, PI), rng); } };
        if (p.name === 'desk' && rng() < .55) standing('chair', 1, 1, .91, -.28 + rng.range(-.12, .12), rng.range(.84, rng() < .3 ? 1.2 : .92), PI + rng.range(-.5, .5), rng);   // (not cells: it rolls away from whoever walks into it)
        if (p.name === 'desk' && rng() < .37) standing('basket', .25, .25, .3, rng.pick(pair) * (width * CELL / 2 + .22), rng.range(-.2, .35), 0, rng);
        if ((p.name === 'copier' && rng() < .45) || (p.name === 'desk' && rng() < .15)) about(rng.int(1, 5), 'sheet', .21, .297, .002, 1.9);
        if (p.name === 'gateseats' && rng() < .14) { const big = rng() < .3; standing('case', big ? .52 : .46, big ? .31 : .27, big ? .78 : .7, rng.range(-.4, .4) * width * CELL, .72, rng.range(-.6, .6), rng); }
        // small things on it, that feel it when it is walked into
        const atop = (name, u, v, make = (e) => model(name, .1, .1, .1, rng, e)) => {
          const turn = rng.range(-PI, PI), a = Math.cos(turn), b = Math.sin(turn);
          gives(name, () => make((x, y, z, w, h, d, c, m, yw = 0, pt = 0, o, l) => part(u + a * x + b * z, p.h + y, v + a * z - b * x, w, h, d, c, m, turn + yw, pt, o, l && compose([0, Math.sin(turn / 2), 0, Math.cos(turn / 2)], l))),
            [px + co * u + si * v, p.y + p.h, pz + co * v - si * u, yaw + turn], [p.x, p.z, p.w, p.d, width * CELL, depth * CELL, p.h, p.floor]);
        };
        if (p.name === 'desk') {
          const q = rng();
          if (q < .14) atop('deskphone', -.76, -.06, (e) => model('phone', .23, .26, .18, rng, e)); else if (q < .27) atop('deskflask', -.8, -.14, (e) => model('flask', .122, .122, .322, rng, e));
          else if (q < .43) loose('fan', 'upright', rng, part, -.78, p.h, -.12);
          else if (q < .49 && cfg.fit.meant) atop('radio', -.7, -.1, (e) => model('radio', .44, .18, .273, rng, e));
          if (rng() < .34) atop('mug', rng.range(.22, .36), rng.range(-.34, -.2)); if (rng() < .2) atop('pencils', .86, -.32);
        }
        if (p.name === 'table') {
          // Round a table for two its chairs, or, in a good half of the cafes, up on it with their legs in the air
          const small = width === 2 && depth === 2 && p.h < .78, up = small && hash(seed, p.x >> 5, p.z >> 5, 905) % 7 < 4;
          if (up) { const a = rng.int(0, 1) * PI / 2; for (const s of pair) if (rng() < .92) { const t = a + (s > 0 ? PI : 0) + rng.range(-.08, .08), l = .31; model('upchair', .4, .4, .5, rng, (x, y, z, w, h, d, c, m, yw = 0, pt = 0, o) => part(-l * Math.sin(t) + Math.cos(t) * x + Math.sin(t) * z, p.h + y, -l * Math.cos(t) + Math.cos(t) * z - Math.sin(t) * x, w, h, d, c, m, yw + t, pt, o)); } }
          else {
            if (small) for (let k = 0, a = rng.int(0, 3); k < 4; k++, a++) if (rng() < [.75, .15, .65, .15][k]) { const t = a * PI / 2, l = rng.range(.6, .82); standing('cafechair', .4, .4, .8, l * Math.sin(t) + rng.range(-.08, .08), l * Math.cos(t) + rng.range(-.08, .08), t + PI + rng.range(-.35, .35), rng); }
            if (rng() < .4) { const u = rng.range(-.25, .25) * width * CELL, v = rng.range(-.25, .25) * depth * CELL; if (rng() < .75) atop('mug', u, v); else atop('deskbottle', u, v, (e) => model('bottle', .075, .075, .24, rng, e)); }
          }
        }
        if (width >= 2 && (p.name === 'table' || p.name === 'counter' || p.name === 'chest') && rng() < .25)
          loose(rng.pick(['radio', 'phone', 'flask', 'fan']), 'upright', rng, part, -.18 * width * CELL, p.h);
        if (p.name === 'bench' && width >= 3 && rng() < .22)
          loose(rng.pick(['suitcase', 'radio', 'flask']), 'upright', rng, part, rng.range(-.29, .29), p.h);
      }
    }
    if (p.floor == null) continue;
    // Uncover the floor underneath, for drawing only. Use the storey at EACH cell
    // (upstairs can be interval 0 on one side of a wall and interval 1 on the other).
    for (let v = Math.max(bz - 1, p.z); v < Math.min(bz + B + 1, p.z + p.d); v++)
      for (let u = Math.max(bx - 1, p.x); u < Math.min(bx + B + 1, p.x + p.w); u++) {
        const j = u - x0 + (v - z0) * stride;
        const S = spaces[spaceAt(j, p.y + p.h)];
        if (!p.open || Math.abs(S.F[j] - p.y - p.h) < .01) occupied.add(j);   // (you can walk about in an open one)
        if (Math.abs(S.F[j] - p.y - p.h) < .01) { S.F[j] = p.y; S.fm[j] = p.floor; }
      }
  }

  // Fuse consecutive half-metre lengths of the same moulding. There should
  // be neither a bevel nor a separate draw instance at every cell boundary.
  const runs = new Map();
  function rail(y, z, h, d, color, mat = 0) {
    const dir = Math.abs(co) > .5 ? 0 : 2;
    const transverse = dir ? px + si * z : pz + co * z;
    const t = dir ? pz : px;
    const key = [yaw, transverse, py + y, h, d, color, mat].join('/');
    const i = runs.get(key);
    if (i !== undefined) {
      const len = boxes[i + 3];
      if (len < 2 && Math.abs(boxes[i + dir] + len / 2 + CELL / 2 - t) < .001) {
        boxes[i + dir] += CELL / 2;
        boxes[i + 3] += CELL;
        for (let j = 0; j < 8; j++) boxes[i + 14 + j] += (light[j] - boxes[i + 14 + j]) * CELL / (len + CELL);
        return;
      }
    }
    runs.set(key, boxes.length);
    emit(0, y, z, CELL, h, d, color, mat);
  }

  const offsets = [-1, 1, -stride, stride];
  const joinery = fit.wood ? 1 : 0;   // (door frames of wood; elsewhere of pressed steel, painted)
  const door = (start, end) => {
    // Leaf and panels are textured. A real jamb and latch throw a shadow over them.
    const trim = fit.frames;
    rail(2.067, .029, .077, .063, trim, joinery);
    if (start) emit(-.213, 1.022, .025, .073, 2.044, .056, trim, joinery);
    if (end) {
      emit(.213, 1.022, .025, .073, 2.044, .056, trim, joinery);
      emit(.104, .99, .016, .052, .143, .03, nickel, metal);
      tube(.104, 1, .05, .016, .055, PI / 2);
      emit(.047, 1, .082, .15, .02, .026, 0xb7a06e, metal);
    }
  };
  const vent = () => {
    emit(0, 0, 0, .468, .046, .468, 0xaba99f, metal);
    emit(0, -.024, 0, .409, .012, .409, ink);
    for (let j = -4; j <= 4; j++) emit(0, -.041, j * .044, .415, .023, .017, nickel, metal, 0, -.42);
  };
  const rad = () => {
    for (const s of pair) tube(s * .422, .211, .094, .014, .422);
    emit(0, .454, .067, .855, .567, .105, 0xb8b3a5, metal);
    for (let i = -7; i <= 7; i++) emit(.054 * i, .454, .126, .032, .54, .033, porcelain, metal);
    for (const y of [.192, .722]) emit(0, y, .085, .88, .04, .135, porcelain, metal);
  };
  const wallObject = (q, height) => {
    if (q < .017 && height > 2.45) {
      // Stopped clocks, all showing the same time. No lettering on the dial.
      const y = Math.min(2.46, height - .32);
      tube(0, y, .037, .213, .08, PI / 2, 0, ink);
      tube(0, y, .072, .188, .019, PI / 2, 0, porcelain);
      const hand = (a, r, length, radius, z) =>
        tube(Math.sin(a) * r, y + Math.cos(a) * r, z, radius, length, a, PI / 2, ink);
      for (let j = 0; j < 12; j++) hand(j * PI / 6, .164, j % 3 ? .02 : .034, .005, .084);
      hand(1.77, .052, .111, .009, .09);
      hand(2.41, .063, .154, .005, .101);
      tube(0, y, .098, .017, .026, PI / 2, 0, ink);
    } else if (q < .024 && height > 2.3) {
      // Intercom with a grille and a silent receiver.
      emit(0, 1.38, .046, .24, .38, .094, 0xaca38d);
      emit(-.06, 1.38, .121, .048, .32, .058, ink);
      for (const s of pair) emit(-.06, 1.38 + s * .123, .143, .079, .097, .082, ink);
      for (let j = 0; j < 5; j++) emit(.05, 1.416 + .014 * j, .094, .08, .005, .006, ink);
      emit(.049, 1.31, .101, .055, .074, .022, porcelain);
      tube(-.06, .605, .041, .009, 1.21, 0, 0, ink);
    } else if (q < .093) {
      const y = q < .062 ? .316 : 1.18;
      emit(0, y, .01, .137, .09, .021, porcelain);
      for (const s of pair) {
        if (y > 1) emit(.03 * s, y, .024, .027, .046, .012, 0xaca897, 0, 0, .13);
        else for (const t of pair) emit(.029 * s + t * .011, y, .022, .006, .021, .004, ink);
      }
    }
  };
  const ladder = () => {
    // Return bends and two stainless rails disappear under the water.
    for (const s of pair) {
      const x = s * .304;
      tube(x, -.43, .146, .025, 2.03);
      tube(x, .294, -.202, .025, .588);
      tube(x, .003, -.202, .066, .018);
      for (let j = 0; j < 9; j++) {
        const a = (j + .5) * PI / 9;
        tube(x, .58 + Math.sin(a) * .174, -.028 - Math.cos(a) * .174, .025, .081, a);
      }
    }
    for (let j = 0; j < 5; j++) emit(0, -.18 - .302 * j, .146, .619, .039, .1, nickel, metal);
  };

  // The ones there is a way up by (holds.js): the same rails over the edge at the top, and a rung for every hold. Its
  // first cell is (x, z), and it stands between that and the next.
  const tall = (x, z, i, d) => {
    const [dx, dz] = SIDES[d], j = i + dx + dz * stride, top = F[j], lo = ladderLow(F[i], wat[i]);
    const m = [(d === 0 ? x : d === 1 ? x + 1 : x + 1) * CELL, (d === 2 ? z : d === 3 ? z + 1 : z + 1) * CELL];
    origin(m[0], top, m[1], Math.atan2(-dx, -dz), i, 0);
    const foot = lo - top - .1;
    for (const s of pair) {
      const u = s * LADDER.half;
      tube(u, (foot + .58) / 2, LADDER.off, .024, .58 - foot);
      tube(u, .294, -.202, .024, .588);
      tube(u, .004, -.202, .062, .02);
      for (let n = 0; n < 9; n++) { const a = (n + .5) * PI / 9; tube(u, .58 + Math.sin(a) * .176, -.026 - Math.cos(a) * .176, .024, .082, a); }
      // held off the wall every couple of metres
      for (let y = -.55; y > foot + .1; y -= 1.8) { tube(u, y, LADDER.off / 2, .013, LADDER.off, PI / 2); tube(u, y, .006, .036, .014, PI / 2); }
    }
    for (const v of rungs(lo, top - .07)) {
      tube(0, v - top, LADDER.off, .017, 2 * LADDER.half, PI / 2, PI / 2, 0xbfc2be);
    }
  };

  // ---------------------------------------------------------------- the sports centre
  // Lines painted on the floor, wherever the floor under both ends and the middle of a stroke is level.
  for (const m of reg.marks || []) {
    const x = (m.x0 + m.x1) / 2, z = (m.z0 + m.z1) / 2;
    if (x < bx || x >= bx + B || z < bz || z >= bz + B) continue;
    if (m.y1 !== undefined) {   // the coping of a balustrade, sloping with its stairs (stairs.js)
      const dx = (m.x1 - m.x0) * CELL, dz = (m.z1 - m.z0) * CELL, l = Math.hypot(dx, dz);
      origin(x * CELL, (m.y0 + m.y1) / 2, z * CELL, 0, Math.floor(x) - x0 + (Math.floor(z) - z0) * stride, 0);
      graded = { w: 1, dim: [1, 1] };
      emit(0, 0, 0, m.w, .21, Math.hypot(l, m.y1 - m.y0) + .02, m.colour, 1, Math.atan2(dx, dz), -Math.atan2(m.y1 - m.y0, l));
      graded = null;
      continue;
    }
    const at = (u, v) => Math.floor(u) - x0 + (Math.floor(v) - z0) * stride, i = at(x, z), f = F[i];
    if (reg.soft && [0, .5, 1].some((t) => reg.soft[at(m.x0 + (m.x1 - m.x0) * t, m.z0 + (m.z1 - m.z0) * t)])) {   // (over ground that bends, bit by bit)
      const g = (u, v) => groundOf(reg, at(u, v), u * CELL, v * CELL), long = Math.hypot(m.x1 - m.x0, m.z1 - m.z0), n = Math.max(1, Math.ceil(long / .8));
      for (let e = 0; e < n; e++) {
        const u0 = m.x0 + (m.x1 - m.x0) * e / n, w0 = m.z0 + (m.z1 - m.z0) * e / n, u1 = m.x0 + (m.x1 - m.x0) * (e + 1) / n, w1 = m.z0 + (m.z1 - m.z0) * (e + 1) / n, p = g(u0, w0), q = g(u1, w1);
        if (Math.max(p, q) > 5000 || Math.abs(p - q) > .5) continue;
        const dx = (u1 - u0) * CELL, dz = (w1 - w0) * CELL, up = Math.atan2(q - p, Math.hypot(dx, dz)), mx = (u0 + u1) / 2, mz = (w0 + w1) / 2;
        origin(mx * CELL, Math.max((p + q) / 2, g(mx, mz)), mz * CELL, -Math.atan2(dz, dx), at(mx, mz), 0);
        emit(0, .008 + m.lift * .0012, 0, Math.hypot(dx, dz, q - p) + m.w * .5, .002, m.w, m.colour, m.soft ? 27 : 8, 0, 0, false, [0, 0, Math.sin(up / 2), Math.cos(up / 2)]);
      }
      continue;
    }
    if (f > 5000 || [[m.x0, m.z0], [m.x1, m.z1]].some(([u, v]) => Math.abs(F[at(u, v)] - f) > .001)) continue;
    const dx = (m.x1 - m.x0) * CELL, dz = (m.z1 - m.z0) * CELL;
    origin(x * CELL, f, z * CELL, 0, i, 0);
    emit(0, .005 + m.lift * .0012, 0, Math.hypot(dx, dz) + m.w * .5, .002, m.w, m.colour, m.soft ? 27 : 8, -Math.atan2(dz, dx));   // (soft: pressed into it, not painted)
  }
  // The holds on the walls of space k of cell i: the same ones the climber's hands will find (holds.js).
  const bolt = (x, z, i, k) => {
    const S = spaces[k], bits = S.hold[i];
    if (cfg.joints) { for (let d = 0; d < 4; d++) if ((bits >> d) & 1 && !((d < 2 ? z : x) & 1)) tall(x, z, i, d); return; }
    for (let d = 0; d < 4; d++) if ((bits >> d) & 1) {
      const [dx, dz] = SIDES[d], span = wallSpan(reg, i, k, reg, i + dx + dz * stride);
      const plane = d < 2 ? x + (d === 1 ? 1 : 0) : z + (d === 3 ? 1 : 0), along = d < 2 ? z : x;
      origin(0, 0, 0, Math.atan2(-dx, -dz), i, k);
      light[7] = S.F[i];
      const yq = rotation(yaw);
      for (const h of columnHolds(world.ground.seed, d, plane, along, span.lo, span.hi)) {
        const q = compose(yq, [0, 0, Math.sin(h.turn / 2), Math.cos(h.turn / 2)]), c = h.colour;
        holds.push(d < 2 ? plane * CELL : h.u, h.v, d < 2 ? h.u : plane * CELL, h.w, h.h, h.d, ...q,
          linear[c >> 16], linear[c >> 8 & 255], linear[c & 255], 10 + h.kind, ...light);
      }
    }
  };
  // Things left on the floor, or half in it, or in a wall or a ceiling. More of them where people played. (`fit.meant`: nothing half in
  // anything as if by mistake: they lie or stand on the floor, and a javelin is stuck only where one could stick, `fit.turf`)
  const LITTER = ['football', 'basketball', 'tennis', 'volleyball', 'bat', 'racket', 'cone', 'shoe', 'bottle', 'paddle', 'skipping', 'dumbbell'];
  const IRON = ['dumbbell', 'dumbbell', 'kettlebell', 'plate', 'plate', 'medicine', 'bottle', 'shoe', 'skipping', 'barbell'];   // (a bar needs a metre clear each way: else it is a disc)
  const LODGED = ['football', 'basketball', 'medicine', 'bowling', 'racket', 'bat', 'dumbbell', 'plate', 'kettlebell', 'shoe', 'volleyball'];
  const HEAVY = ['bench', 'treadmill', 'bike', 'hurdle', 'box', 'press', 'barbell', 'javelin', 'javelin', 'cone'];
  const zone = world.zoneAt(bi, bj), { arch, base } = zone;
  const lost = (x, z, X, Z, i, k) => {
    const S = spaces[k], f = S.F[i], c = S.C[i], q = frand(seed, x, z, 1201 + k);
    // (on level ground, and with nothing overhead changing within a cell of it)
    const flat = (n, a, y) => { for (let v = -n; v <= n; v++) for (let u = -n; u <= n; u++) { const j = i + u + v * stride; if (a[j] !== y || occupied.has(j)) return false; } return true; };
    const many = (arch === 'lockers' ? .0062 : arch === 'stadium' ? .0007 : arch === 'final' ? .0005 : arch === 'weights' ? .0075 : .0044) * fit.litter;   // (fit.litter: how much of that there is)
    if (q < many && flat(1, S.F, f)) {
      const r = makeRng(hash(seed, x, z, 1211 + k)), t = r(), pool = arch === 'weights' ? IRON : LITTER;
      origin(X, f, Z, r.range(-PI, PI), i, k);
      if (t < .16 && flat(2, S.F, f)) {   // somebody dropped a whole net of them
        const kind = r.pick(BALLS.slice(0, 4)), D = kind[1];
        for (let n = r.int(3, 9); n > 0; n--) { const a = r.range(0, 2 * PI), R = Math.sqrt(r()) * .85, u = R * Math.cos(a), v = R * Math.sin(a); gives(kind[0], () => emit(u, D / 2 - .002, v, D, D, D, kind[3], kind[2], r.range(-PI, PI), r.range(-PI, PI), 2), [px + co * u + si * v, py, pz + co * v - si * u, yaw]); }
      } else if (t < .72 || fit.meant) { let name = r.pick(pool); if (name === 'barbell' && !flat(2, S.F, f)) name = 'plate'; gives(name, () => loose(name, 'upright', r, emit)); }
      else loose(r.pick(LODGED), 'floor', r, emit, 0, 0, 0, { show: .2 });
      return;
    }
    const bare = arch === 'stadium' || arch === 'final';
    if (q > (bare ? .9999 : .9994) && f < c - 2.4 && flat(1, S.F, f) && (!fit.meant || fit.turf?.includes(S.fm[i]))) {   // a javelin that came down here
      const r = makeRng(hash(seed, x, z, 1221 + k)), lean = r.range(.1, .5), a = r.range(-PI, PI);
      origin(X, f, Z, a, i, k);
      model('javelin', .03, .03, 2.3, r, (u, y, v, w, h, d, col, mat, yw, pt, round) => emit(0, Math.cos(lean) * (y - .22), Math.sin(lean) * (y - .22), w, h, d, col, mat, 0, lean, round));
      return;
    }
    if (!fit.meant && !bare && q > .9975 && q < .9994 && !S.emi[i] && c - f > 3.3 && flat(1, S.C, c)) {
      const r = makeRng(hash(seed, x, z, 1231 + k));
      origin(X, c, Z, 0, i, k);
      loose(r.pick(r() < .5 ? HEAVY : LODGED), 'ceiling', r, emit, 0, 0, 0, { sink: .42 });
    }
  };
  const stuck = (x, z, s, i, k, h, clear) => {
    const q = frand(seed, x, z, 1241 + s + 4 * k);
    if (q > .0068 || !clear) return;
    const r = makeRng(hash(seed, x, z, 1251 + s + 4 * k));
    // (a hoop on a wall nobody could shoot at, at any height and, where nothing is meant, not always the right way up)
    if (q < .0011 && h > 2.6) {
      const y = r.range(1.95, Math.max(2, h - 1.3)), turned = r() < .5 ? 0 : r.range(-PI, PI), a = fit.meant ? 0 : turned, co = Math.cos(a), si = Math.sin(a);
      model('hoop', 1.2, .5, 1.1, r, (u, v, t, w, hh, d, col, mat, yw = 0, pt = 0, round) => {
        const b = v - .5;
        emit(co * u - si * b, y + .5 + si * u + co * b, t + .26, w, hh, d, col, mat, 0, 0, round, compose([0, 0, Math.sin(a / 2), Math.cos(a / 2)], rotation(yw, pt)));
      });
    } else if (!fit.meant) loose(r.pick(LODGED), 'wall', r, emit, 0, 0, 0, { out: .2, top: Math.min(h - .2, r() < .6 ? 2.2 : 6) });
  };

  // What the loop at the end has in hand: space k of cell i at (x, z) (S: the storey, f to c: from floor to ceiling, h: how high, X, Z: its middle in metres,
  // fl, cm: finishes), and side s of it (j: the cell there, (nx, nz): the way the wall there faces, along: from one cell to the next along it)
  let x, z, i, X, Z, k, S, f, c, h, fl, cm, inside, s, j, nx, nz, along;
  const wallOrigin = () => origin(X - nx * .25, f, Z - nz * .25, normals[s], i, k);

  // Is the lamp over cell i set back in a well of its own, or is that just a higher ceiling beside a lower one?
  const well = (i, c) => offsets.every((o) => { let j = i, n = 0; while (emi[j] && C[j] === c && n++ < 9) j += o; return C[j] < c - .25; });
  const drain = (x, z) => { const u = x >> 3, v = z >> 3, h = hash(seed, u, v, 705); return h % 100 < 38 && x === u * 8 + 1 + ((h >>> 8) % 6) && z === v * 8 + 1 + ((h >>> 12) % 6); };
  // Up which way does the wall beside cell i follow a flight of stairs (the offices)? 1, -1, or 0 for the flat
  const slope = (i, a) => { const f = S.F[i], p = S.F[i - a] - f, q = S.F[i + a] - f; return Math.abs(Math.abs(q) - .2) < .01 && Math.abs(p + q) < .01 ? Math.sign(q) : 0; };
  // The skirting of one cell. Along a flight it is one sloping board, as long as the flight or as eight stairs
  const skirt = (at, holds, y, high, z, d, color, mat) => {
    if (reg.soft && !k && reg.soft[i]) {   // (on ground that bends it lies along the edge of it)
      const [p, q] = [[2, 0], [1, 3], [0, 1], [3, 2]][s], u = reg.G[i * 4 + p], v = reg.G[i * 4 + q], up = Math.atan2(v - u, CELL);
      emit(0, y + (u + v) / 2 - f, z, Math.hypot(CELL, v - u) + .012, high, d, color, mat, 0, 0, false, [0, 0, Math.sin(up / 2), Math.cos(up / 2)]);
      return;
    }
    const up = cfg.stairs ? slope(i, along) : 0;
    if (!up) { rail(y, z, high, d, color, mat); return; }
    const goes = (t) => holds(t) && slope(i + t * along, along) === up;
    // (`at` counts the way local x runs, so boards begin where the eighths do, whatever block that is in)
    if ((at & 7) !== 0 && goes(-1)) return;
    let n = 1;
    while (((at + n) & 7) !== 0 && goes(n)) n++;
    // (its top end is cut square: under the end of the board on the landing, so that there is no gap)
    const more = goes(up > 0 ? n : -1) ? 0 : .06;
    emit((n - 1) * CELL / 2 + up * more * .46, .055 + up * (n - 1) * .1 + more * .19, z, n * Math.hypot(CELL, .2) + more, .31 * .93, d, color, mat, 0, 0, false, [0, 0, Math.sin(up * RAKE / 2), Math.cos(RAKE / 2)]);
  };

  const lampFrame = () => {
    const e = S.emi, ec = S.emc;
    // Outer extrusion around a troffer, including the ones that have gone out.
    for (const n of [0, 1, 2, 3]) {
      const j = i + offsets[n];
      if (e[j] && !(ec[j] & 64) && S.C[j] === c) continue;
      origin(X, c, Z, normals[n], i, k);
      if (inset) rail(inset / 2 - .007, -.236, inset + .036, .052, 0x68665e, metal);   // (a little over the edge of the hole, or the light behind it sparkles there)
      else rail(-.029, -.237, .065, .046, 0x807d72, metal);
      if (cfg.water && well(i, c) && C[j] < c - .25 && C[j] > c - 2 && C[j] > Math.max(f, wat[i]) + 2.2) {
        // Return a folded aluminium lip along the bottom of a light well.
        rail(C[j] - c - .018, -.229, .052, .106, 0xa5aaa7, metal);
        rail(C[j] - c + .032, -.183, .091, .022, nickel, metal);
      }
      if (fit.outdoors && cm === LAYER.SKY) {
        rail(-.067, -.229, .083, .041, ink, metal);
        emit(0, -.107, -.112, .018, .021, .274, nickel, metal);
      }
    }
  };
  // Vents sit along a duct: a line of them every few metres, 4 m from one to the next, all one way in a zone, one here and there blanked off
  const duct = hash(seed, zone.bx, zone.bz, 701), apart = 11 + (duct >>> 9) % 5;
  const ducted = () => {
    const u = duct & 1 ? z : x, v = duct & 1 ? x : z;
    if (((v - (duct >>> 1) % apart) % apart + apart) % apart || (u - (duct >>> 5)) & 7 || frand(seed, x, z, 701) > .78) return false;
    return offsets.every((o) => S.C[i + o] === c && S.F[i + o] < 5000 && !S.emi[i + o]);
  };
  const ceilingThing = () => {
    // A ceiling tile hanging from its T bar, or the underside of an object
    // caught in the ceiling. Keep the entire footprint clear of lights.
    if (!S.emi[i] && h > 2.57 && cm === fit.tiles && frand(seed, x, z, 897) < .0045) {
      const a = frand(seed, x, z, 899) * .68 + .27;
      origin(X, c, Z, PI / 2 * (hash(seed, x, z, 900) % 4), i, k);
      emit(0, 0, 0, .477, .017, .477, ink);
      const drop = .238 * Math.sin(a), shift = .238 * (1 - Math.cos(a));
      emit(0, -drop, -shift, .467, .033, .477, 0xb1a990, 0, 0, a);
      tube(.172, -drop * .83, .16 * Math.cos(a) - shift, .003, drop * 1.68, 0, 0, ink);
    } else if (!fit.meant && fit.tiles && !S.emi[i] && h > 2.94 && frand(seed, x, z, 898) < .0013 &&
               [-1, 0, 1].every(v => [-1, 0, 1].every(u => {
                 const t = i + u + v * stride;
                 return C[t] === c && F[t] === f && !emi[t] && !occupied.has(t);
               }))) {
      origin(X, c, Z, 0, i, k);
      const r = makeRng(hash(seed, x, z, 901));
      loose(r.pick(['chair', 'chair', 'cartons', 'suitcase', 'fan', 'radio']), 'ceiling', r, emit);
    } else if (!S.emi[i] && inside && h > 2.34 && !fit.outdoors && !(cfg.belts && cm === LAYER.SPECIAL) && ducted()) {   // (not in the underside of a belt)
      origin(X, c, Z, 0, i, k);
      vent();
    }
  };
  // one to a square of 4 m at most, on the level, never on stairs
  const drainCover = () => {
    if (![-1, 0, 1].every((v) => [-1, 0, 1].every((u) => { const t = i + u + v * stride; return F[t] === f && !(wat[t] > f); }))) return;
    origin(X, f, Z, 0, i, k);
    emit(0, .002, 0, .215, .005, .215, ink);
    for (let j = -4; j <= 4; j++) emit(0, .007, j * .022, .22, .009, .011, nickel, metal);
  };
  const chimneyPot = () => {
    origin(X, f, Z, 0, i, k);
    for (const y of [-.08, -.34, -.77]) emit(0, y, 0, .516, .037, .516, ink, metal);
    for (const a of pair) for (const b of pair) {
      emit(.237 * a, -.42, .237 * b, .053, .82, .053, 0x464642, metal);
      tube(.207 * a, .015, .207 * b, .016, .036, 0, 0, ink);
    }
    if (S.emi[i]) emit(0, .073, 0, .508, .035, .508, 0x4c4943, metal);
  };
  const overflow = () => {
    // A slotted overflow channel sunk along the dry side of the waterline.
    origin(X - nx * .25, F[j], Z - nz * .25, normals[s], j, 0);
    rail(.004, -.026, .012, .058, 0x285e64, metal);
    rail(.004, -.083, .009, .042, 0x454947, metal);
    if (frand(seed, x, z, 481 + s) < .047 && C[i] - F[j] > 2.3 &&
        C[j] - F[j] > 2.3 && F[j] - f < 14 &&
        [-1, 0, 1].every(t => F[j + along * t] === F[j] && C[j + along * t] > F[j] + 1.9 &&
        wat[i + along * t] === wat[i] && F[i + along * t] < F[j] - 1.65) &&
        [1, 2, 3, 4, 5, 6].every(t => frand(seed, x - nz * t, z + nx * t, 481 + s) >= .047)) ladder();
  };
  // Glazing bars sit inside the reveal; never span a walkable opening.
  const glaze = () => {
    if (!(fit.windows && h > .74 && h < 1.45 ||
      fl === fit.shopfront && Math.abs(h - 2.2) < .01 && Math.abs(f - .5) < .01)) return;
    const open = t => spaces.some(q => q.F[t] < f - .21 && q.C[t] >= c - .01);
    if (!open(j) || !open(i - offsets[s])) return;
    origin(X, f, Z, normals[s], i, k);
    // (one pane from bar to bar)
    const like = (t) => F[t] === f && C[t] === c, first = (x + z) % 2 === 0;
    const two = first && like(i + along);
    if (first || !like(i - along)) emit(two ? CELL / 2 : 0, h / 2, 0, two ? 2 * CELL : CELL, h - .052, .009, 0x93aeb3, 5);
    const trim = fit.outdoors ? 0xc3bba7 : 0x595854;
    for (const y of [.034, h - .034]) rail(y, 0, .064, .132, trim, metal);
    if (fit.windows) rail(h * .71, 0, .041, .064, trim, metal);
    if (fit.outdoors) {
      // A projecting sill and drip edges at the two faces of the reveal.
      rail(.018, 0, .04, .63, 0xada99c);
      for (const t of pair) rail(.002, t * .287, .056, .054, 0xaaa79a);
    }
    if (F[i - along] !== f || (x + z) % 2 === 0) emit(-.228, h / 2, 0, .044, h, .09, trim, metal);
    if (F[i + along] !== f) emit(.228, h / 2, 0, .044, h, .09, trim, metal);
  };
  const cornice = () => {
    // (none where the ceiling comes down in steps, or in the thickness of an arch)
    let a = 1, b = 1;
    while (a < 3 && S.F[i + a * along] < 5000 && S.C[i + a * along] === c) a++;
    while (b < 3 && S.F[i - b * along] < 5000 && S.C[i - b * along] === c) b++;
    if (!fit.beams || a + b > 3 || (S.F[i + a * along] > 5000 && S.F[i - b * along] > 5000)) {
      wallOrigin();
      rail(h - .021, .015, .042, .035, 0xbab5a4);
    }
  };
  // Rainwater leaders clipped to the facade between doors, with a shoe at the pavement and straps where the storeys meet.
  const leader = () => {
    if (dd[i] || dd[i - along] || dd[i + along]) return;
    wallOrigin();
    tube(0, h/2 + .05, .095, .052, h - .1, 0, 0, 0x484441);
    tube(0, .096, .128, .054, .14, -.73, 0, 0x484441);
    for (let t = .31; t < h; t += 1.47) {
      tube(0, t, .095, .062, .046, 0, 0, 0x67635c);
      emit(0, t, .04, .044, .036, .081, ink, metal);
    }
  };
  // A continuous supply pipe above the waterline. Turn it back
  // through the wall at both ends, including across chunk boundaries.
  const supplyPipe = () => {
    const fits = t => F[j + t] > 5000 && C[i + t] === c && c > Math.max(F[i + t], wat[i + t]) + 2.55;
    if (c >= 9 || !fits(0)) return;
    let run = 1;   // (a short stretch between two corners is no place for a pipe)
    for (const t of pair) for (let n = 1; n < 6 && fits(n * t * along); n++) run++;
    if (run < 6) return;
    const start = !fits(-along), end = !fits(along);
    if ((start && end) || (start && !fits(2 * along)) || (end && !fits(-2 * along))) return;
    wallOrigin();
    const y = h - .182;
    tube(start ? .065 : end ? -.065 : 0, y, .144, .044, start || end ? .37 : .5, PI / 2, PI / 2);
    if (start || end) {
      const t = start ? -1 : 1;
      tube(t * .12, y, .073, .045, .146, PI / 2);
      tube(t * .12, y, .016, .072, .032, PI / 2, 0, ink);
      tube(t * .12, y, .144, .05, .09, PI / 2, PI / 2);
    } else if ((x + z) % 4 === 0) {
      tube(0, y, .144, .055, .056, PI / 2, PI / 2, ink);
      emit(0, y, .056, .038, .046, .118, nickel, metal);
    }
  };
  // What stands or hangs at the foot of a wall (q: 0..1, out of a hash)
  const clutter = (q, interior) => {
    const clear = q < .011 && F[j] > 5000 && pair.every(t =>
      F[j + t * along] > 5000 && F[i + t * along] === f && !dd[i + t * along] && !occupied.has(i + t * along));
    if (clear && q < fit.clutter) {
      const r = makeRng(hash(seed, x, z, 914 + s));
      const placement = r();
      // (`meant`: nothing is half in a wall or a floor as if by mistake. What is sunk is plainly meant to be, a whole chair down to its
      // seat in the carpet, and that is seldom)
      if (fit.meant && placement < .78) {
        if (placement < .04 && F[2 * i - j] === f) { wallOrigin(); const a = r.range(-PI, PI); model('chair', 1, 1, .91, r, (u, y, t, w, h, d, color, mat, turn, ...rest) => emit(u, y - .43, t + .55, w, h, d, color, mat, turn + a, ...rest)); }
      } else if (placement < .4) {
        loose(r.pick(['files', 'suitcase', 'radio', 'fan', 'phone']), 'wall', r, emit);
      } else if (placement < .78) {
        loose(r.pick(['suitcase', 'radio', 'phone', 'flask', 'fan']), 'floor', r, emit, 0, 0, .21);
      } else gives('flask', () => loose('flask', 'upright', r, emit, 0, 0, .102), [px + si * .102, py, pz + co * .102, yaw]);
    } else if (interior && clear) rad();
    else if (interior) wallObject(q, h);
  };

  for (z = bz; z < bz + B; z++) for (x = bx; x < bx + B; x++) {
    i = x - x0 + (z - z0) * stride; X = (x + .5) * CELL; Z = (z + .5) * CELL;
    if (F[i] > 5000) continue;
    for (k = 0; k < spaces.length && spaces[k].F[i] < 5000; k++) {
      if (reg.mute && reg.mute[i] > -5000) break;   // (built piece by piece: softplay.js)
      S = spaces[k]; f = S.F[i]; c = S.C[i]; h = c - f; fl = S.fm[i]; cm = S.cm[i];
      inside = cm !== LAYER.SKY && h > 1.88 && h < 12 && !(fit.outdoors && fl === ROOF);
      const wet = wat[i] > f + .02;
      if (S.hold && S.hold[i]) bolt(x, z, i, k);
      if (fit.litter && !occupied.has(i)) lost(x, z, X, Z, i, k);
      if (S.emi[i] > 0 && !(S.emc[i] & 64)) lampFrame();
      ceilingThing();
      if (cfg.water && !wet && inside && drain(x, z)) drainCover();
      if (fit.outdoors && cm === LAYER.SKY && h > 5 && fl === 4 && f > .85 && f < 1.1) chimneyPot();

      for (s = 0; s < 4; s++) {
        j = i + offsets[s]; nx = s === 0 ? 1 : s === 1 ? -1 : 0; nz = s === 2 ? 1 : s === 3 ? -1 : 0; along = nz - nx * stride;
        if (reg.mute && reg.mute[j] > -5000) continue;   // (nor is anything fixed to what is)
        if (cfg.water && wet && F[j] >= wat[i] && F[j] - wat[i] < .24) { overflow(); continue; }
        if (s % 2 === 0) glaze();
        // (no space next door overlaps this one)
        const solid = !spaces.some(q => q.F[j] < c - .01 && q.C[j] > f + .01);
        const skirted = fit.indoors === true || !!fit.indoors?.includes(fl), interior = skirted && fit.lived;
        // (over a doorway too, where the wall goes on; not along a beam)
        const over = !solid && fit.beams && F[j] === f && C[j] - f < 2.35 && C[j] < c - .1;
        if ((solid || over) && inside && !wet && skirted && h < 4.8) cornice();
        // A picture rail round the papered halls of the offices, all of it at one height whatever the floor does under it
        if (h > 3.3 && fit.papered?.includes(S.wm[i])) {
          const y = base + 2.72;
          if (y > f + .4 && y < c - .4 && (F[j] > 5000 || C[j] < y) && !spaces.some((q) => q.F[j] < y + .05 && q.C[j] > y - .05)) { wallOrigin(); rail(y - f, .012, .058, .024, 0x705038, 1); }
        }
        // A ground-floor door can have an upstairs window directly over it.
        if (!k && h > 2.15 && (dd[i] & (1 << s)) && (solid || F[j] > f + 2.15)) {
          wallOrigin();
          const bit = 1 << s;
          let n = 0;
          while (n < 12 && (dd[i - (n + 1) * along] & bit)) n++;
          door(!(n & 1), !!(n & 1));
          continue;
        }
        if (fit.outdoors && solid && fl === 1 && h > 2.4 && h < 8 && cm === 4 && (x + z) % 7 === 0) leader();
        if (fit.litter && solid && !dd[i] && !(S.hold && S.hold[i]) && h > 2.3) {
          const clear = pair.every(t => [-1, 0, 1].every(u => !spaces.some(q => q.F[j + (t + u) * along] < c - .01 && q.C[j + (t + u) * along] > f + .01)) && S.F[i + t * along] === f && S.C[i + t * along] === c && !(S.hold && S.hold[i + t * along]) && !occupied.has(i + t * along));
          wallOrigin();
          stuck(x, z, s, i, k, h, clear && !occupied.has(i));
        }
        if (cfg.water) { supplyPipe(); continue; }
        if (!inside || wet) continue;
        // a wall that stops at the chest has its skirting too, and a wooden edge to its top
        const at = nx ? -nx * z : nz * x;   // (which cell this is, the way local x runs)
        if (cfg.stairs && F[j] < 5000 && F[j] > f + .9 && !(dd[i] & (1 << s))) {
          wallOrigin();
          skirt(at, (t) => F[j + t * along] < 5000 && F[j + t * along] > F[i + t * along] + .9, .061, .122, .014, .034, fit.skirting, 1);
          if (arch === 'halfwalls') rail(F[j] - f - .018, .008, .045, .036, 0x755a3c, 1);
        }
        if (solid) {
          wallOrigin();
          const q = frand(seed, x, z, 717 + s + 4 * k);
          if (skirted) skirt(at, (t) => F[j + t * along] > 5000, .061, .122, .014, .034, fit.skirting, fit.wood ? 1 : metal);
          if (skirted && h > 2.24 && q < .093 && !dd[i] && !k && !occupied.has(i)) clutter(q, interior);
          if (fit.rails?.includes(fl)) {
            rail(.266, .012, .45, .029, 0x56493d, metal);
            rail(.505, .019, .033, .045, 0xa58151, metal);
          }
        } else if (Math.abs(F[j] - f) < .005 && C[j] - f > 1.8 && C[j] - f < 2.32 && c - C[j] > .12 && !fit.padded?.includes(S.wm[i])) {
          // Header and jambs, fitted from outside the opening.
          wallOrigin();
          const trim = fit.openings;
          rail(C[j] - f + .028, .01, .077, .05, trim, joinery);   // (its underside a centimetre below that of the wall, not in it)
          for (const t of pair) if (F[j + along * t] > f + 2.1)
            emit(.25 * t, (C[j] - f) / 2 + .009, .009, .074, C[j] - f + .018, .056, trim, joinery);
        }
      }
    }
  }
  // the structure of a stadium's roof (stadium-roof.js), in the light of what is under it
  if (roof) {
    const part = (into, a, b, w, h, c, mat) => {
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...u), d = u.map((v) => v / l), m = Math.hypot(d[0], d[2]), s = m < .05 ? [1, 0, 0] : [d[2] / m, 0, -d[0] / m], t = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]];
      const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2, z = (a[2] + b[2]) / 2, g = roof.light(x, z), k = .72;
      into.push(x, y, z, ...(into === rods ? [w, l, w, ...basis(t, d, s)] : [w, h, l, ...basis(s, t, d)]), ...c, mat, g[0] * k, g[1] * k, g[2] * k, g[3] * k, g[4], Math.min(g[5], .2), g[6], y - 9);
    };
    roofParts(roof.plan, bi, bj, (a, b, w, h, c, mat) => part(boxes, a, b, w, h, c, mat), (a, b, w, c) => part(rods, a, b, w, w, c, 2), (x, y, z, on, col) => {
      const c = cfg.lightCols[col], up = roofAt(roof.plan, x, z), put = (dy, w, h, colour, mat, li) => boxes.push(x, y + dy, z, w, h, w, 0, 0, 0, 1, ...colour, mat, ...li, 0, -.4, 0, y - 9), g = roof.light(x, z).slice(0, 4).map((v) => v * .6);
      put(.16, .72, .3, [.1, .105, .11], 2, g); put(0, 1.02, .07, [.3, .31, .32], 2, g); put(-.045, .9, .03, [.95, .97, 1], 4, on === 2 ? [0, 0, 0, 1] : on ? [...c, 0] : g.map((v) => v * .16));
      if (up > y + .5) part(boxes, [x, y + .3, z], [x, up, z], .04, .04, [.36, .37, .38], 2);
    });
  }
  const counts = [], order = [[], [], []];
  const out = { boxes: batch(boxes, counts, .23, .022, null, order[0]), rods: batch(rods, counts, .23, .022, null, order[1]), glass: batch(glass, counts), leaves: batch(leaves, counts),
    holds: batch(holds, counts, .05, .012), balls: batch(balls, counts, .1, .01, null, order[2]), counts, props: Float32Array.from(props), crafts };
  // What gives: for each HEAD numbers, the last of them how many parts it has; and for each part which batch it is in (0 boxes, 1 rods, 2 balls, 3 `props`) and where in it
  const heads = [], parts = [], from = [out.boxes, out.rods, out.balls];
  for (const g of loosened) {
    const b = g.pop(), a = g.pop(), before = parts.length;
    for (let q = 0; q < 4; q++) for (let j = a[q]; j < b[q]; j++) parts.push(q, q === 3 ? j : order[q][j]);
    heads.push(...g, (parts.length - before) / 2);
  }
  const given = new Float32Array(parts.length / 2 * INSTANCE_FLOATS);   // (and what each looks like: the batches are gone once they are drawn)
  for (let k = 0; k < parts.length; k += 2) if (parts[k] < 3) given.set(from[parts[k]].subarray(parts[k + 1] * INSTANCE_FLOATS, (parts[k + 1] + 1) * INSTANCE_FLOATS), k / 2 * INSTANCE_FLOATS);
  return Object.assign(out, { gives: Float32Array.from(heads), giving: Uint32Array.from(parts), given });
}
