// More of the ordinary in the three levels that are walked longest: what state a room has been left in (its finishes: before anything
// stands in it) and the things that are about (models-lived.js). Everything goes down as in traces.js, with a clear way round it
// (`Room.put`), or flat on the floor where it gives when walked into (GIVES in props.js), so that nothing here can shut anybody in.
//   offices  being moved out of, being painted, damp underfoot, never finished
//   baths    a line or a chequer of tile down the floor, under repair, lockers along the walls
//   mall     what stands in the concourse and in shops after hours
import { LAYER, distField } from './genlib.js';
import { vnoise } from './rng.js';

const SIDE = [[0, 1], [1, 0], [0, -1], [-1, 0]];
// texture layers (textures.js)
const SCREED = 16, SOAKED = 10, DARKTILE = 6;

// how many of something: so many to a block, on average
const count = (R, per) => { const x = per * R.c.zd.bw * R.c.zd.bh; return Math.floor(x) + (R.r() < x % 1 ? 1 : 0); };
// `name`, solid, w by d cells and h high, n times: against a wall (`wall`) or anywhere there is room round it
function stand(R, n, name, w, d, h, wall = false) {
  const { c, r } = R;
  for (let t = 0; n > 0 && t < 70; t++) {
    const s = r.int(0, 3);
    let x = r.int(1, c.W - 6), z = r.int(1, c.D - 6);
    if (wall) {   // back until there is something behind it
      const [fx, fz] = SIDE[s];
      let k = 0;
      while (k++ < 24 && c.inb(x - fx, z - fz) && !c.sol(x - fx, z - fz)) { x -= fx; z -= fz; }
      if (!c.sol(x - fx, z - fz)) continue;
      if (fx < 0) x -= d - 1; if (fz < 0) z -= d - 1;
    }
    if (R.put(name, x, z, w, d, h, s, wall)) n--;
  }
}
// `name` flat on the floor (nothing solid: w by d cells of level dry floor, a cell clear round them)
function lay(R, n, name, w, d, h, turn = 3.1) {
  const { c, r } = R;
  for (let t = 0; n > 0 && t < 60; t++) {
    const x = r.int(2, c.W - 3 - w), z = r.int(2, c.D - 3 - d);
    if (R.floor(x - 1, z - 1, x + w + 1, z + d + 1) === null || !R.free(x, z, x + w, z + d) || c.anyKeep(x, z, x + w, z + d)) continue;
    R.mark(name, [x, z], [x + w - 1, z + d - 1], SIDE[r.int(0, 3)], c.F[c.i(x, z)], h, r.range(-turn, turn));
    R.take(x, z, x + w, z + d); n--;
  }
}
// `name` flat on the floor like that, but where somebody would have put it: against a wall, w cells of it along and d out from it,
// its back to the wall (or in a corner), a cell clear before and beside it
function byWall(R, n, name, w, d, h, turn = .25) {
  const { c, r } = R;
  for (let t = 0; n > 0 && t < 90; t++) {
    const s = r.int(0, 3), [fx, fz] = SIDE[s], W = fx ? d : w, D = fx ? w : d;
    let x = r.int(2, c.W - 3 - W), z = r.int(2, c.D - 3 - D);
    for (let k = 0; k < 24 && c.inb(x - fx, z - fz) && !c.sol(x - fx, z - fz); k++) { x -= fx; z -= fz; }
    let back = true;
    for (let q = 0; q < w; q++) back &&= c.sol(x + (fx ? (fx > 0 ? -1 : W) : q), z + (fx ? q : fz > 0 ? -1 : D));
    const x0 = x - (fx < 0 || !fx ? 1 : 0), z0 = z - (fz < 0 || !fz ? 1 : 0), x1 = x + W + (fx > 0 || !fx ? 1 : 0), z1 = z + D + (fz > 0 || !fz ? 1 : 0);
    if (!back || R.floor(x, z, x + W, z + D) === null || !R.free(x, z, x + W, z + D) || c.anyKeep(x0, z0, x1, z1)) continue;
    let clear = true;   // (nothing solid in the way past it, and no doorway beside it)
    for (let v = z0; v < z1; v++) for (let u = x0; u < x1; u++) if (!(u >= x && u < x + W && v >= z && v < z + D) && (c.sol(u, v) || c.dd[c.i(u, v)])) clear = false;
    if (!clear) continue;
    R.mark(name, [x, z], [x + W - 1, z + D - 1], SIDE[s], c.F[c.i(x, z)], h, r.range(-turn, turn));
    R.take(x, z, x + W, z + D); n--;
  }
}
// `name` on a wall, n cells of it
function onWall(R, many, name, n, h) {
  const { c, r } = R;
  for (let t = 0; many > 0 && t < 250; t++) { const x = r.int(1, c.W - 2), z = r.int(1, c.D - 2), s = r.int(0, 3); if (R.wall(x, z, s, n, 2.1)) { R.hang(name, x, z, s, n, 0, h); many--; } }
}

// ------------------------------------------------------------------------------------------ the offices
const OFFICES = ['maze', 'offices', 'pillars', 'arcade', 'halfwalls', 'records'];
export function officeFinish(c, r) {
  const { W, D, zd, pal } = c;
  if (!OFFICES.includes(zd.arch) || zd.isExit || zd.isStart) return '';
  const state = r.weighted([['', 64], ['moving', 12], ['painting', 9], ['damp', 9], ['unfinished', 6]]);
  if (!state) return state;
  const sd = zd.seed & 0xffffff;
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const i = c.i(x, z);
    if (c.F[i] > 5000) continue;
    const gx = c.gx0 + x, gz = c.gz0 + z;
    if (state === 'painting') { if (vnoise(sd, gx / 9, gz / 9) < .52) c.wm[i] = LAYER.PLASTER; }   // (as far as they got)
    else if (state === 'damp') { if (vnoise(sd, gx / 11, gz / 11) * .75 + vnoise(sd + 1, gx / 3, gz / 3) * .25 > .53) c.fm[i] = SOAKED; }
    else if (state === 'unfinished') { c.wm[i] = LAYER.PLASTER; if (c.fm[i] === pal.floor || c.fm[i] === pal.floor2) c.fm[i] = SCREED; }
  }
  return state;
}
export function officeThings(R, state) {
  const { c } = R, { arch } = c.zd;
  if (!R || c.zd.isExit || ['void', 'nested', 'hills', 'terrace', 'plinths'].includes(arch)) return;
  const hall = arch === 'pillars' || arch === 'arcade', k = arch === 'records' ? .3 : 1, some = (p) => count(R, p * k);
  if (state === 'moving') { stand(R, some(2.5), 'archive', 2, 1, 1.16, true); stand(R, some(2), 'archive', 4, 1, .87); stand(R, some(1.2), 'cartons', 2, 1, .84); lay(R, some(2), 'binders', 2, 2, .1); stand(R, some(.8), 'posttrolley', 2, 2, 1); byWall(R, some(1), 'suitcase', 2, 1, .5); }
  if (state === 'painting') { byWall(R, some(2.5), 'paintpots', 2, 2, .3); stand(R, some(1.2), 'ladder', 1, 1, 1.5); }
  if (state === 'damp') { lay(R, some(3.5), 'bucket', 1, 1, .27); byWall(R, some(1), 'deadplant', 1, 2, 1.1, 3.1); }
  if (state === 'unfinished') { stand(R, some(2.5), 'tilestack', 2, 2, .4); stand(R, some(1.2), 'ladder', 1, 1, 1.5); stand(R, some(.8), 'partitions', 4, 1, 1.5, !hall); byWall(R, some(.7), 'paintpots', 2, 2, .3); }
  // ---- and on any floor, now and then
  stand(R, some(hall ? .2 : .45), 'watercooler', 1, 1, 1.5, true);
  stand(R, some(.9), 'whiteboard', 4, 1, 1.9, true);   // (its back to a wall, facing the room)
  stand(R, some(hall ? .15 : .3), 'copieropen', 2, 2, 1.16, true);
  stand(R, some(.35), 'partitions', 4, 1, 1.5, !hall);
  stand(R, some(.3), 'posttrolley', 2, 2, 1);
  byWall(R, some(.15), 'suitcase', 2, 1, .5);   // (somebody's, packed, and not taken)
  stand(R, some(.25), 'tilestack', 2, 2, .4, !hall);
  stand(R, some(.35), 'archive', 2, 1, 1.16, true);
  byWall(R, some(.5), 'coatstand', 1, 2, 1.75, 3.1);
  lay(R, some(.55), 'binders', 2, 2, .1);
  byWall(R, some(.6), 'deadplant', 1, 2, 1.1, 3.1);
}

// ------------------------------------------------------------------------------------------ the baths
// (the rooms of the plainest kind, which are most often met)
export function bathFinish(c, r) {
  const { W, D, zd, pal, base } = c;
  if (!['corridors', 'cubicles', 'rings', 'meander'].includes(zd.arch) || zd.isExit || zd.isStart) return '';
  const state = r.weighted([['', 40], ['line', 17], ['chequer', 12], ['works', 13], ['lockers', zd.arch === 'corridors' ? 18 : 0]]);
  if (!state || state === 'lockers') return state;
  const sd = zd.seed & 0xffffff;
  const dry = (i) => c.F[i] < 5000 && Math.abs(c.F[i] - base) < .01 && !(c.wat[i] > c.F[i]);
  // how far each cell is from a wall
  const solid = new Uint8Array(W * D);
  for (let i = 0; i < W * D; i++) solid[i] = c.F[i] > 5000 ? 1 : 0;
  const far = distField(W, D, solid, true);
  const tone = pal.floor === DARKTILE ? 0 : DARKTILE;
  for (let z = 1; z < D - 1; z++) for (let x = 1; x < W - 1; x++) {
    const i = c.i(x, z), gx = c.gx0 + x, gz = c.gz0 + z;
    if (!dry(i)) continue;
    if (state === 'line') { if (far[i] === 2) c.fm[i] = tone; }   // (a band a tile wide, a step in from the walls, round every corner)
    else if (state === 'chequer') { if (((gx >> 1) + (gz >> 1)) & 1) c.fm[i] = pal.floor2 === pal.floor ? tone : pal.floor2; }
    else {
      if (vnoise(sd, gx / 6, gz / 6) > .6) c.wm[i] = LAYER.PLASTER;   // (the tiles off the wall down to the bed)
      if (vnoise(sd + 1, gx / 4, gz / 4) > .7) c.fm[i] = 5;
    }
  }
  return state;
}
export function bathThings(R, state) {
  const { c } = R, { arch } = c.zd, lanes = arch === 'lanes', changing = arch === 'cubicles';
  if (state === 'lockers') for (let k = count(R, 5); k > 0; k--) stand(R, 1, 'lockers', R.r.int(3, 8), 1, 1.9, true);
  if (state === 'works') { stand(R, count(R, 2), 'tileboxes', 2, 2, .65, true); stand(R, count(R, 1), 'ladder', 1, 1, 1.5); lay(R, count(R, 1.2), 'mopbucket', 1, 1, .5); lay(R, count(R, 1.5), 'bucket', 1, 1, .27); }
  stand(R, count(R, .45), 'drinkfountain', 1, 1, 1, true);
  stand(R, count(R, changing ? .8 : .3), 'laundrycart', 2, 2, .95);
  stand(R, count(R, lanes ? 2 : .35), 'kickboards', 2, 1, .65, true);
  stand(R, count(R, changing ? .7 : .2), 'weighscale', 1, 1, 1.5, true);
  stand(R, count(R, lanes ? .9 : .08), 'lanereel', 4, 2, 1.1);
  stand(R, count(R, .2), 'tileboxes', 2, 2, .65, true);
  onWall(R, count(R, changing ? 1.8 : .3), 'hairdryers', 4, 1.6);
  lay(R, count(R, .55), 'mopbucket', 1, 1, .5);
}

// ------------------------------------------------------------------------------------------ the mall
export function mallThings(R) {
  const { c, r } = R, hall = c.zd.arch === 'hallway';
  if (hall) {
    const state = r.weighted([['', 62], ['cleaning', 20], ['cleared', 18]]);
    if (state === 'cleaning') { stand(R, 1, 'scrubber', 2, 3, 1.1); lay(R, count(R, 2), 'wetsign', 1, 1, .62); lay(R, count(R, 1), 'mopbucket', 1, 1, .5); }
    if (state === 'cleared') { stand(R, count(R, 2.5), 'foldtables', 4, 1, .95); stand(R, count(R, 1.2), 'archive', 4, 1, .87); }
  }
  stand(R, count(R, hall ? .6 : .12), 'gumball', r.int(1, 3), 1, 1.3, true);
  stand(R, count(R, hall ? .35 : .04), 'photobooth', 3, 3, 2.1, true);
  stand(R, count(R, hall ? .3 : .12), 'foldtables', 4, 1, .95, true);
  stand(R, count(R, hall ? .1 : .03), 'scrubber', 2, 3, 1.1);
  stand(R, count(R, hall ? .4 : .25), 'shopbaskets', 1, 1, .9, true);
  lay(R, count(R, hall ? .9 : .25), 'fakeplant', 1, 1, 1.4);
  lay(R, count(R, hall ? .3 : .5), 'shopbasket', 1, 1, .3);
  lay(R, count(R, hall ? .25 : .1), 'wetsign', 1, 1, .62);
}
