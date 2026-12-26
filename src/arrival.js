// The slide at the end of the playground and the one that comes out in the airport are one slide: the same tube, going round the same way at
// the same slope, with the same joints and the same light in it. So whoever is in the one can be moved into the other between two pictures, a whole number of
// ROUNDs along, and there is nothing to be seen of it (slide.js `hop`). Until the airport is there the tube goes on: they are moved up it
// again in the same way. Pure.
//   coil: [k0, k1]   the points of a slide between which it is like that
//   endless          it has no end; arrives: it has no beginning, and nobody gets into it on foot
import { SEG } from './arch-play.js';

export const ROUND = 60;                                     // points after which it all repeats: joints every 5, lamps every 12
export const COIL = { radius: 2, steep: .4, r: .47, colour: [0.86, 0.17, 0.014], glow: 0.5 };
export const DUSK = [.2, .115, .05];                         // what light there is round the tube where it is in nothing (slidemesh.js `own`)

// where on slide `to` it is just as it is s metres along the one they are on
export const alike = (to, s) => { const from = to.coil[0] * SEG, round = ROUND * SEG; return from + (((s - from) % round) + round) % round; };

// The end of it: a tube that comes down out of the dark, goes round once more in the room, and lets go of them going along (dx, dz) at the point (x, y, z), nearly
// level over the last `run` metres, so that they are no faster than somebody can stand up from. roof: where the ceiling is it comes through
export function lastSlide(x, y, z, dx, dz, run, roof) {
  const pts = [[x, y, z]], turn = SEG * Math.sqrt(1 - COIL.steep ** 2) / COIL.radius; let a = Math.atan2(dx, dz), s = 0, h = 0, steady = 0;
  // (backwards, from the end up)
  while (steady < ROUND + 24) {
    const fall = Math.min(COIL.steep, .035 + Math.max(0, s - run + 1) * .11), flat = Math.sqrt(1 - fall * fall), p = pts.at(-1);
    pts.push([p[0] - Math.sin(a) * SEG * flat, p[1] + fall * SEG, p[2] - Math.cos(a) * SEG * flat]);
    s += SEG; h += fall * SEG;
    if (s > run) a -= fall < COIL.steep ? SEG * flat / COIL.radius : turn;
    if (fall === COIL.steep && y + h > roof + 2) steady++;
  }
  pts.reverse();
  return { pts: Float32Array.from(pts.flat()), r: COIL.r, tube: true, colour: COIL.colour, glow: COIL.glow, arrives: true, coil: [14, 14 + ROUND], own: [roof - .8, roof + .8] };
}
