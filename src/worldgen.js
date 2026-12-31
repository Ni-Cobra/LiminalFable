// Procedural world generator (pure JS, no rendering) — runs in a worker and in Node tests.
//
// Representation: an infinite field of 0.5 m cells. Every cell has a floor height F and a ceiling
// height C; solid matter is everything outside [F, C]. Walls, stairs, pits, windows, door
// headers, light wells, pools... are all just different F/C patterns. On levels with `layers`
// a cell may carry more open intervals above the first (`decks`, genlib.js): galleries, bridges,
// roofs, tunnels over tunnels.
//
// Layout:  blocks (24 m) -> zones (1x1, 2x1, 1x2 or 2x2 blocks) -> archetype interior.
//   * every zone has a base floor level taken from low frequency noise (so the world drifts up/down)
//   * every block edge between two zones owns one "portal" (door / opening / wide / grand) derived
//     from a hash of the edge, so both neighbours agree on it without generating each other
//   * level differences between zones are absorbed by a stair vestibule on the W/N side owner, or,
//     on a level with `climbs`, where they are too big for that, by a wall with holds on it on the
//     lower side, whichever side that is: the portal is up there, at the higher floor
//     (level 0 stands on large sections at heights of their own and lays out its staircases itself: stairs.js)
//   * a "keep" mask reserves the vestibules; archetypes are free everywhere else but must be
//     walkable back to the keep area (checked by test/gen.test.mjs)
//   * each level bends these rules its own way (see LEVELS): the baths have no doors, the mall lays
//     out its own hallways across blocks and fills the rest with a grid of shops, the estate has no
//     zone walls at all: streets between zones, courtyards of 4x4 blocks, and two-storey ranges of
//     flats thirty metres deep on the lines between them; the sports centre is built upwards: its
//     zones are metres above and below each other, and its rooms are stacked inside them
//
// Archetypes live in arch-carpet.js / arch-baths.js / arch-mall.js / arch-sports.js / arch-estate.js / arch-play.js / arch-terminal.js / arch-metro.js.

import { hash, frand, makeRng, vnoise } from './rng.js';
import { settle } from './relief.js';
import { CELL, B, STEP, RG, SOLID, NOWATER, FLOOR, PIT_DEPTH, CLIMB_OVER, Ctx } from './genlib.js';
import { MALL, HALL_FLOORS, mallForced, mallPortal, mallExit, mallStartable, mallPost, hallStart, mallDrift } from './arch-mall.js';
import { CARPET, officeFurniture } from './arch-carpet.js';
import { BATHS } from './arch-baths.js';
import { bathers, shopThings } from './traces.js';
import { SPORTS, sportsBase, sportsExit, sportsPlan, sportsBounds, rockFinish } from './arch-sports.js';
import { PLAY } from './arch-play.js';
import { FRAME } from './arch-frame.js';
import { GARDEN } from './arch-garden.js';
import { SCHOOL } from './arch-school.js';
import { TERMINAL } from './arch-terminal.js';
import { METRO } from './arch-metro.js';
import { AIRCRAFT_ZONE } from './arch-aircraft.js';
import { airportPlan, airportPortal, airportExit } from './airport-plan.js';
import { airportStart } from './airport-way.js';
import { airportPost } from './airport-kit.js';
import { ESTATE, streets, estatePortal, estateBand, estateForced, estateExit, estateStartable } from './arch-estate.js';
import { sectionBase, stairs } from './stairs.js';
import * as sections from './sections.js';
import { dress } from './threshold.js';
import { NONE, PIT, POOL, ESCALATOR, SLIDE, AIRCRAFT, LIT_HOUSE, ESTATE_HOUSE } from './exits.js';
import { thinOut } from './sparse.js';
import { stairwell, mallRooms, gymNextDoor, machinery, gardenSchool } from './places.js';
import { Rock } from './rock.js';
import { roofAt } from './stadium-roof.js';

const START_CLEAR = 5.6, START_FAR = 6.8;   // blocks (24 m): about 135-165 m (a level may say otherwise: `away`)
export { CELL, B, STEP, NOWATER, PIT_DEPTH };

// The levels the game plays, in the order it plays them. A level's number is only its name (LEVELS and the
// other tables, and `?level=`, go by it): this is the one place that says what follows what. The
// ones that are not here still work, and are still tested, but nothing in the game leads there.
export const ORDER = [0, 1, 2, 3, 5, 6];
const beside = (level, by) => { const k = ORDER.indexOf(level); return k < 0 ? null : ORDER[k + by] ?? null; };
// the level after this one, or before it (null: there is none)
export const nextLevel = (level) => beside(level, 1), prevLevel = (level) => beside(level, -1);

// What every level is. What they all have (docs/levels.md has the rest, the rules that only some of them bend):
//   arch      [archetype, weight]; startArch, exitArch: those of the start and the way out
//   away, thicken  if not the usual: blocks from the start to the nearest way out; and from which they are two, and four, to a region (`_thickened`)
//   away, thicken  if not as usual (absent): [nearest, furthest] blocks from the start to its way out; and blocks from the start at which there are two
//             ways out to a region, and four (`_thickened`)
//   exit      how the way out is gone through (exits.js); start: how somebody arrives (World.findStart), arrive: how fast
//             the picture comes up then (per second, .45 if it does not say)
//   palettes, lightCols, lightColW   finishes (layers of textures.js) and colours of light, and how common each is
//   light     what is baked into it (bake.js): light there is anyway, how much comes back off the walls, and how strong a lamp is;
//             lamps(zd, r): the shape of a zone's
//   portals   [kind, weight, min width, max width]; patterns: weights of 1x1, 2x2, 2x1, 1x2 zones
//   fit       what is fixed to it once it stands (details.js), and what has got into its ceilings (chunkgen.js)
//   hears     which of its rooms can be heard from where somebody is (places.js); happens: what may happen there (happenings.js)
//   calm      so many seconds more before the creature may turn up
//   crowded   its furniture stays as it was put, however good it is (sparse.js)
//   breakers  in a chase no lamp of it fails: the whole building goes dark at once, for some seconds at a time (failing.js)
// What it looks and sounds like is in tables of the same order: SURFACES (textures.js), LOOK (materials.js), SOUND (ambience.js).
//
// What `fit` can have in it (numbers of finishes are layers of textures.js):
//   frames, openings   the colour of the frames of doors and of doorways; wood: they are wood, not painted steel
//   padded             the walls that have none, being foam
//   indoors            true, or the floors, on which walls have mouldings along their foot (`skirting`: the colour) and head
//   clutter            how much has been left lying at the foot of those walls (0..1); lived: and what hangs on them
//   papered, rails     the walls that have a picture rail, the floors along which walls have a rail to keep trolleys off
//   sunk               how deep the lamps are set into the ceiling (m)
//   windows            a gap in a wall at the height of one is glazed; shopfront: so is a tall one over this floor
//   beams              ceilings come down in steps, of plaster if no higher than this (m, by archetype, .45 if it does not say)
//   tiles              the ceiling that has tiles hanging out of it, and things that fell up into it
//   stained            there are old leaks and replaced tiles in the ceilings; damp: the floors that show the leaks too
//   silhouettes        desks, chairs and planters throw a shadow like their own, not that of the box they stand for
//   litter             somebody was playing here, and left things on, in and over everything
//   shed               the ceiling that is a black roof with nothing on it: drawn a metre at a time
//   outdoors           a street, with houses in it
export const LEVELS = [
  { // 0 — carpet, wallpaper, fluorescent tubes: a lattice of rooms behind doors, on large flat sections
    // of different heights, with staircases wherever two of them meet (`base`, `stairs`: stairs.js)
    water: false, base: sectionBase, stairs, cuts: 0.27, deep: 12, furnish: officeFurniture, calm: 12,
    away: [4.4, 5.0], thicken: [8, 14],   // the way out is nearer than elsewhere, and there are more of them the further one has gone
    arch: [['maze', 26], ['offices', 18], ['pillars', 12], ['terrace', 9], ['plinths', 9], ['arcade', 8], ['hills', 7], ['void', 8], ['records', 9], ['nested', 5], ['halfwalls', 4]],
    startArch: 'maze', exitArch: 'pitroom', exit: PIT, start: 'floor',
    light: { ambient: [0.016, 0.014, 0.009], bounce: 0.39, gain: 0.38 },
    lamps(zd, r) { zd.lsize = r.pick([[2, 2], [2, 2], [1, 4], [4, 1], [2, 4]]); },
    fit: {
      frames: 0x705038, wood: true, openings: 0x755a3c, skirting: 0x604832, indoors: true, lived: true, clutter: 0.008, meant: true, sunk: 0.055, windows: true, stained: true, silhouettes: true,
      damp: [0, 1, 11, 12], tiles: 4, papered: [2, 3], beams: { arcade: .25, pillars: .85, nested: 0 },
    },
    hears: stairwell, happens: ['row', 'tube', 'still', 'phone', 'lift'],
    palettes: [
      [{ floor: 0, floor2: 1, basin: 1, wall: 2, wall2: 5, ceil: 4 }, 40],
      [{ floor: 1, floor2: 0, basin: 0, wall: 3, wall2: 6, ceil: 4 }, 24],
      [{ floor: 7, floor2: 0, basin: 1, wall: 5, wall2: 6, ceil: 4 }, 14],
      [{ floor: 0, floor2: 7, basin: 1, wall: 6, wall2: 2, ceil: 5 }, 16],
      [{ floor: 11, floor2: 1, basin: 1, wall: 14, wall2: 5, ceil: 4 }, 16],
      [{ floor: 12, floor2: 0, basin: 1, wall: 13, wall2: 6, ceil: 4 }, 16],
    ],
    lightCols: [[1.0, 0.93, 0.72], [0.82, 1.0, 0.88], [1.0, 0.7, 0.42], [1, 1, 1]],
    lightColW: [[0, 74], [1, 16], [2, 10]],
    fakeDoors: { maze: 0.05, offices: 0.12, arcade: 0.03, pillars: 0.04 },
    portals: [['door', 30, 2, 2], ['opening', 32, 3, 6], ['wide', 24, 8, 16], ['grand', 14, 20, 30]],
    patterns: [34, 18, 24, 24],
  },
  { // 1 — tile, water, daylight wells: corridors carved out of solid, lap pools, ring corridors,
    // cubicles, cascades, diving wells; rarer big rooms (round pools, canals, cisterns); no doors
    // anywhere, and most of the water is over your head (some of it a very long way over it). It lies in
    // sections, each flat and at a height of its own (sections.js: `base`, and `joints`, what joins them)
    water: true, base: sections.sectionBase, joints: sections, cuts: 0.36, deep: 14, high: 14, arrive: 1.6, furnish: bathers,
    arch: [['corridors', 24], ['lanes', 13], ['rings', 11], ['cubicles', 11], ['cascade', 9], ['meander', 9], ['canals', 8], ['well', 7], ['baths', 6], ['cistern', 4]],
    startArch: 'startpool', exitArch: 'descent', exit: POOL, start: 'pool',
    light: { ambient: [0.022, 0.03, 0.034], bounce: 0.5, gain: 0.365 },
    lamps(zd, r) {   // daylight wells, or lamps; and it is dim where all of it is navy tile
      const wells = r() < 0.6;
      if (wells) { zd.lsize = r.pick([[4, 4], [4, 4], [2, 6], [6, 6]]); zd.lwell = r.pick([0.8, 1.2, 1.6]); }
      if (zd.pal.floor === 6) { zd.lightP *= 0.5; zd.lightCol = r.pick([1, 1, 2]); }
    },
    fit: { frames: 0xcac1ab, openings: 0xd7cdb5 },
    happens: ['row', 'tube', 'shower', 'drip'],
    palettes: [
      [{ floor: 0, floor2: 7, basin: 1, wall: 2, wall2: 3, ceil: 4 }, 42],
      [{ floor: 7, floor2: 0, basin: 1, wall: 3, wall2: 2, ceil: 4 }, 18],
      [{ floor: 6, floor2: 0, basin: 6, wall: 6, wall2: 2, ceil: 5 }, 14],
      [{ floor: 0, floor2: 1, basin: 3, wall: 2, wall2: 1, ceil: 2 }, 26],
      [{ floor: 0, floor2: 11, basin: 11, wall: 2, wall2: 11, ceil: 4 }, 18],
      [{ floor: 12, floor2: 0, basin: 1, wall: 2, wall2: 12, ceil: 4 }, 14],
    ],
    lightCols: [[0.9, 1.0, 1.1], [0.25, 0.95, 0.85], [1.0, 0.8, 0.55], [1, 1, 1]],
    lightColW: [[0, 70], [2, 18], [1, 12]],
    fakeDoors: {},
    portals: [['opening', 52, 3, 5], ['wide', 36, 6, 10], ['grand', 12, 14, 20]],
    patterns: [46, 6, 24, 24],
  },
  { // 2 — a shopping mall after hours: hallways and shops, and now and then, behind a shop, one of the big
    // rooms every mall has. The level lays out its own hallways (one per exit region, along x or z in a
    // checkerboard, never meeting) and decides every edge between blocks; all the rest is a grid of shops,
    // on one storey but for the galleries of an atrium (`layers`)
    water: false, levelAmp: 0, cuts: 0.32, layers: 4, deep: 3.5, slab: true,
    arch: [['units', 68], ['stores', 32], ['atrium', 14], ['cinema', 13], ['foodhall', 13], ['docks', 13]],
    forced: mallForced, portal: mallPortal, exitAt: mallExit, drift: mallDrift, startable: mallStartable, post: mallPost, furnish: shopThings,
    startArch: 'hallway', exitArch: 'escalator', exit: ESCALATOR, start: 'hall',
    light: { ambient: [0.015, 0.014, 0.013], bounce: 0.42, gain: 0.305 },
    fit: { frames: 0x787b79, openings: 0x6f7072, skirting: 0x56514c, indoors: true, clutter: 0.003, sunk: 0.055, stained: true, silhouettes: true, shopfront: 13, rails: HALL_FLOORS },
    hears: mallRooms, happens: ['row', 'tube', 'still', 'phone', 'chime', 'lift'],
    music: HALL_FLOORS,   // the floors the PA plays over (main.js / audio.js)
    palettes: [[{ floor: 0, floor2: 1, basin: 7, wall: 2, wall2: 5, ceil: 4 }, 1]],
    // warm, cool, pink, white, green, blue, amber: every shop picks its own
    lightCols: [[1.0, 0.9, 0.76], [0.82, 0.94, 1.12], [1.0, 0.6, 0.76], [1, 1, 1], [0.78, 1.06, 0.86], [0.5, 0.72, 1.25], [1.0, 0.66, 0.36]],
    lightColW: [[0, 1]],
    fakeDoors: { units: 0.03, stores: 0.02 },
    driftWall: 2,   // (the walls of the way out under the end wall: escalator.js)
    patterns: [26, 28, 23, 23],
  },
  { // 3 — a sports centre, built upwards. Neighbouring zones are often metres apart in height, and
    // where they are the way between them is a climbing wall (`climbs`); inside a zone floors, tunnels
    // and ledges are stacked up to four deep. Mostly changing rooms, weight rooms, corridors, squash courts
    // and service corridors on three levels, then stadiums (under a ceiling), and here and there the gym
    water: false, base: sportsBase, cuts: 0.36, layers: 4, climbs: true, tall: true, salt: 4,
    arch: [['weights', 24], ['lockers', 22], ['passages', 26], ['service', 18], ['courts', 12]],
    // the climbing gym is not made of cells at all: it is what there is between, over and under the
    // rooms, halls without end in any direction (rock.js), and `plan` says which blocks are rooms
    rock: true, plan: sportsPlan, bounds: sportsBounds, finish: rockFinish, rg: 8,
    exitAt: sportsExit, exitSize: 4,   // the way out is a house in the middle of a stadium of 4x4 blocks
    startArch: 'stadium', exitArch: 'final', exit: LIT_HOUSE, start: 'field', post: (c, r) => dress(c, r, false),
    light: { ambient: [0.019, 0.02, 0.022], bounce: 0.44, gain: 0.36 },
    lamps(zd) { if (zd.isStart) { zd.lightP = 0.85; zd.deadP = 0.03; zd.flickP = 0; } },   // (they wake where it can all be seen)
    fit: { frames: 0x6b7378, openings: 0x6b7378, litter: .66, meant: true, turf: [1, 3, 7] },
    hears: gymNextDoor, happens: ['row', 'tube', 'still', 'shower', 'treadmill', 'bowl'],
    palettes: [
      [{ floor: 0, floor2: 18, basin: 12, wall: 6, wall2: 5, ceil: 17, climb: 4 }, 40],
      [{ floor: 0, floor2: 12, basin: 12, wall: 5, wall2: 6, ceil: 17, climb: 4 }, 30],
      [{ floor: 12, floor2: 0, basin: 0, wall: 6, wall2: 5, ceil: 5, climb: 4 }, 30],
      [{ floor: 0, floor2: 18, basin: 12, wall: 14, wall2: 6, ceil: 17, climb: 4 }, 16],   // (tiled to the ceiling)
      [{ floor: 19, floor2: 18, basin: 12, wall: 13, wall2: 5, ceil: 5, climb: 4 }, 12],   // (lined with plywood)
    ],
    lightCols: [[0.95, 1.0, 1.04], [1.0, 0.92, 0.76], [0.8, 1.02, 0.9], [1, 1, 1], [1.0, 0.7, 0.4], [1.0, 0.76, 0.46]],   // (the last: the lamps in the house)
    lightColW: [[0, 66], [1, 22], [2, 12]],
    fakeDoors: { lockers: 0.05, service: 0.05, weights: 0.02, passages: 0.07 },
    portals: [['door', 22, 2, 2], ['opening', 34, 4, 6], ['wide', 30, 8, 14], ['grand', 14, 16, 24]],
    patterns: [30, 20, 25, 25],
  },
  { // 4 — (not part of the game any more: see ORDER) a housing estate at night, under a ceiling: no zone walls, streets between zones;
    // courtyards of 4x4 blocks, and on the lines between them ranges of two-storey flats thirty
    // metres deep, crossed through pends, arches and lobbies (`portal`). The blocks either side of
    // a line are the range's (`forced`, all of them keep: `band`), the 2x2 in the middle are houses
    water: false, levelAmp: 0, cuts: 0.31, layers: 2, salt: 3, open: true, band: estateBand, portal: estatePortal, post: streets,
    forced: estateForced, exitAt: estateExit, startable: estateStartable,
    arch: [['lots', 66], ['park', 10], ['carpark', 10], ['hall', 8], ['close', 6]],
    startArch: 'wake', exitArch: 'home', exit: ESTATE_HOUSE, start: 'house',
    light: { ambient: [0.011, 0.014, 0.026], bounce: 0.34, gain: 0.56 },
    fit: { frames: 0xcac1ab, wood: true, openings: 0xd7cdb5, skirting: 0xb9aa8c, indoors: [13, 19, 21, 22, 23], lived: true, clutter: 0.003, windows: true, outdoors: true },
    happens: [],
    palettes: [[{ floor: 0, floor2: 1, basin: 7, wall: 12, wall2: 2, ceil: 11 }, 1]],
    lightCols: [[1.0, 0.76, 0.46], [0.55, 0.72, 1.0], [1.0, 0.6, 0.28], [1, 1, 1]],
    lightColW: [[0, 1]],
    fakeDoors: {},
    patterns: [30, 16, 27, 27],
  },
  { // 5 — (played between the sports centre and the airport: see ORDER) an indoor playground. Down is easy here and
    // up is work: rooms are packed into frames of padded cells up to four floors high, and besides the ways a body can
    // walk there are the ones it can only fall or slide along, into balls (`balls`: cells may have them, `bal`)
    water: false, balls: true, levelAmp: 0.7, cuts: 0.3, layers: 4, deep: 26, header: 3.2,
    arch: [['frame', 36], ['sea', 14], ['shafts', 12], ['party', 14], ['burrow', 12], ['splash', 7], ['blocks', 8], ['garden', 17], ['school', 19]],
    startArch: 'cloaks', exitArch: 'chute', exit: SLIDE, start: 'house', post: dress,
    light: { ambient: [0.018, 0.017, 0.018], bounce: 0.47, gain: 0.35 },
    fit: { frames: 0xcac1ab, openings: 0xd7cdb5, padded: [3, 4, 6, 7, 17], shed: 16 },
    hears: gardenSchool, happens: ['row', 'tube', 'still', 'balloon', 'ball', 'rocker', 'lesson'],
    palettes: [
      [{ floor: 0, floor2: 1, basin: 9, wall: 13, wall2: 5, ceil: 16 }, 40],
      [{ floor: 2, floor2: 0, basin: 9, wall: 5, wall2: 13, ceil: 16 }, 34],
      [{ floor: 0, floor2: 2, basin: 9, wall: 11, wall2: 5, ceil: 16 }, 26],
    ],
    // white, warm, red, yellow, blue, green, and the light in the last slide
    lightCols: [[0.96, 1.0, 1.02], [1.0, 0.86, 0.66], [1.15, 0.42, 0.34], [1.05, 0.8, 0.34], [0.4, 0.62, 1.2], [0.5, 1.02, 0.56], [1.15, 0.62, 0.24]],
    lightColW: [[0, 72], [1, 28]],
    fakeDoors: { party: 0.04, cloaks: 0.03 },
    portals: [['door', 20, 2, 2], ['opening', 38, 4, 6], ['wide', 30, 8, 14], ['grand', 12, 16, 22]],
    patterns: [30, 24, 23, 23],
  },
  { // 6 — (the last one: see ORDER) an airport at night: districts two or three blocks a side, like a chessboard, one of terminal and one of metro
    // by turns, so that the way on is always down, through and up again. The whole plan is the level's own (`plan`, `portal`: airport-plan.js), and each
    // district is one zone. Under the high places there is a roof that is not there (`sky` in LOOK); baggage belts go through some of the walls (`belts`: belts.js)
    water: false, levelAmp: 0, cuts: 0.2, layers: 3, belts: true, slab: [0, -5.5, -9.75], deep: 20, high: 99, rg: 8, pa: true, breakers: true, plastic: 12,
    crowded: true, plan: airportPlan, portal: airportPortal, exitAt: airportExit, begin: airportStart, post: airportPost,
    arch: [['concourse', 1], ['underground', 1]],   // (`plan` says which)
    startArch: 'arrivals', exitArch: 'aircraft', exit: AIRCRAFT, start: 'belt',
    light: { ambient: [0.012, 0.014, 0.017], bounce: 0.46, gain: 0.36 },
    fit: { frames: 0x868c90, openings: 0x868c90, sunk: 0.055, silhouettes: true },
    hears: machinery, happens: ['row', 'tube', 'still', 'lift', 'wheels', 'boards', 'train'],
    palettes: [[{ floor: 0, floor2: 5, basin: 3, wall: 2, wall2: 5, ceil: 5 }, 1]],
    // cold, warm, sodium, the light of a screen with nothing on it, and the light of the halls
    lightCols: [[0.86, 1.0, 1.1], [1.0, 0.82, 0.6], [1.15, 0.58, 0.2], [0.42, 0.62, 1.2], [1.02, 1.03, 1.0]],
    lightColW: [[0, 1]],
    fakeDoors: {},
    patterns: [100, 0, 0, 0],
  },
];

// how much likelier an archetype gets in a 1-, 2- or 4-block zone
const SIZEW = {
  void: [0.25, 1, 4], cistern: [0.25, 1, 4], pillars: [1, 1.6, 1.6], hills: [1, 1.6, 1.6],
  stores: [0.35, 1.2, 2.4], atrium: [0, 0, 2.6], cinema: [0, 1.1, 1], foodhall: [0, 1.1, 1.3], docks: [0.5, 1, 0.8],
  close: [0, 0, 6], hall: [1, 1.5, 0.5], park: [0.6, 1, 2.5], carpark: [1, 1, 0.4],
  climbing: [1, 1.2, 0.9], stadium: [0.12, 1, 3.6], weights: [1, 1.1, 0.5], lockers: [1.2, 1, 0.3], service: [1, 1, 0.8],
  nested: [0.5, 1, 2], halfwalls: [0.3, 1, 3],
  frame: [0.6, 1.2, 2], sea: [0.3, 1, 2.4], shafts: [1.4, 1, 0.5], party: [1.2, 1.1, 0.5], burrow: [1.2, 1, 0.5], splash: [1, 1, 0.8], blocks: [0.8, 1.2, 1], garden: [0.7, 1.1, 1.8], school: [0.7, 1.2, 1.5],
  baths: [1, 0.7, 0.5], lanes: [1, 1.4, 0.8], rings: [1.3, 0.8, 0.5], cascade: [0.3, 1.6, 1.2], well: [1.3, 0.8, 0.5],
};

// Power cuts: here and there a circuit has gone, and every light on it with it. A slow noise over
// the level says where: under the level's `cuts` they are out, a little above it they are failing
// (.25 is about an eighth of the ground, .35 a quarter). It goes
// by where a light is, not by zone, so the dark begins in the middle of a hall and runs on through
// the rooms behind it. Lights marked `stay` (the ones an archetype is built round, and the lit way
// through a range of flats) are on whatever happens, and so are the start's and the exit's.
const OUTAGE = { size: 56, edge: 0.05 };   // cells between the noise's nodes; how wide the failing edge is

// every archetype there is, by name (all levels share the names: two of the same would quietly be one)
const ARCH = {};
for (const own of [CARPET, BATHS, MALL, SPORTS, ESTATE, PLAY, FRAME, GARDEN, SCHOOL, TERMINAL, METRO, AIRCRAFT_ZONE]) for (const name in own) {
  if (ARCH[name]) throw new Error(`two archetypes are called ${name}`);
  ARCH[name] = own[name];
}

const stairsCount = (delta) => Math.max(0, Math.ceil(Math.abs(delta) / STEP - 1e-6) - 1);

// Doors that lead nowhere: a door leaf painted on a straight piece of wall.
function fakeDoors(c, r, p) {
  const { W, D, F, C, base } = c;
  const ok = (x, z) => {
    if (!c.inb(x, z)) return false;
    const i = x + z * W;
    return Math.abs(F[i] - base) < 0.01 && C[i] >= base + 2.39 && !c.dd[i] && !(c.hold && c.hold[i]);
  };
  const S = (x, z) => c.sol(x, z);
  for (let z = 1; z < D; z++) for (let x = 1; x < W - 1; x++) {
    if (!((c.gx0 + x) & 1) && ok(x, z) && ok(x + 1, z)) {
      if (S(x - 1, z - 1) && S(x, z - 1) && S(x + 1, z - 1) && S(x + 2, z - 1) && r() < p) { c.dd[c.i(x, z)] |= 4; c.dd[c.i(x + 1, z)] |= 4; }
      else if (S(x - 1, z + 1) && S(x, z + 1) && S(x + 1, z + 1) && S(x + 2, z + 1) && r() < p) { c.dd[c.i(x, z)] |= 8; c.dd[c.i(x + 1, z)] |= 8; }
    }
    if (!((c.gz0 + z) & 1) && z < D - 1 && ok(x, z) && ok(x, z + 1)) {
      if (S(x - 1, z - 1) && S(x - 1, z) && S(x - 1, z + 1) && S(x - 1, z + 2) && r() < p) { c.dd[c.i(x, z)] |= 1; c.dd[c.i(x, z + 1)] |= 1; }
      else if (S(x + 1, z - 1) && S(x + 1, z) && S(x + 1, z + 1) && S(x + 1, z + 2) && r() < p) { c.dd[c.i(x, z)] |= 2; c.dd[c.i(x, z + 1)] |= 2; }
    }
  }
}

// The lower side of a portal to a zone too far above it for stairs: the wall under the opening, and
// a little either side of it, has holds on it, and the vestibule at its foot is a shaft that goes up
// past the opening. (The higher side needs nothing: its floor just ends there.)
function climbPortal(c, p) {
  const rise = p.nb.base - c.base;
  if (rise < 0) return;
  const { W, D, base } = c, roof = Math.max(base + c.H, p.nb.base + 3.4);
  const at = (t, k) => (p.side === 0 ? [k, t] : p.side === 1 ? [W - k, t] : p.side === 2 ? [t, k] : [t, D - k]);   // k: cells out from the wall
  const lo = Math.max(1, p.a - 2), hi = Math.min(p.side < 2 ? D : W, p.a + p.w + 2);
  for (let t = lo; t < hi; t++) for (let k = 1; k < 4; k++) {
    const [x, z] = at(t, k), i = c.i(x, z);
    c.C[i] = Math.max(c.C[i], roof); c.wm[i] = c.pal.climb;   // (two of them can share a corner)
    if (k === 1) c.setHold(x, z, 0, p.side);
  }
  const m = (p.a + (p.w >> 1)) & ~1, [x, z] = at(m, p.side & 1 ? 3 : 2);
  c.light(x, z, 2, 2, { E: 0.9, stay: true, flick: false });
}

// Cut a zone's own (W / N) portals, with stairs when the neighbour sits at another level
function doorway(c, p) {
  const { W, D, base, cfg } = c;
  if (p.j) { cfg.joints.carve(c, p); return; }
  if (p.climb) climbPortal(c, p);
  if (p.rock) {
    const e = p.side & 1, V = p.side < 2 ? W : D;
    for (let t = p.a; t < p.a + p.w; t++) {
      const x = p.side < 2 ? (e ? V - 1 : 0) : t, z = p.side < 2 ? t : e ? V - 1 : 0, i = c.i(x, z);
      c.single(x, z, base, base + p.h);
      c.fm[i] = c.pal.floor; c.wm[i] = c.pal.wall; c.cm[i] = c.pal.ceil; c.wat[i] = NOWATER;
    }
    return;
  }
  if (p.stair || (p.side !== 0 && p.side !== 2)) return;   // (`stairs` cuts its own)
  const nb = p.nb, n = p.n;
  if (p.climb) {   // an opening at the higher of the two floors
    const f = Math.max(base, nb.base), h = Math.max(2.2, Math.min(p.kind === 'door' ? 2.2 : 3.2, (nb.base > base ? nb.H : c.H)));
    for (let t = 0; t < p.w; t++) {
      if (p.w >= 12 && t % 6 === 5 && t < p.w - 1) continue;
      const x = p.side === 0 ? 0 : p.a + t, z = p.side === 0 ? p.a + t : 0, i = c.i(x, z);
      c.single(x, z, f, f + h);
      c.fm[i] = c.pal.floor; c.wm[i] = c.pal.wall; c.cm[i] = c.pal.ceil;
    }
    return;
  }
  const hdr = p.kind === 'door' ? 2.2 : Math.max(2.2, Math.min(nb.base + nb.H, base + c.H, nb.base + (cfg.header || 1e9)) - nb.base);
  for (let t = 0; t < p.w; t++) {
    if (p.w >= 12 && t % 6 === 5 && t < p.w - 1) continue;
    for (let k = 0; k <= n; k++) {
      const x = p.side === 0 ? k : p.a + t, z = p.side === 0 ? p.a + t : k;
      const i = c.i(x, z);
      const f = k === 0 ? nb.base : nb.base + ((base - nb.base) * k) / (n + 1);
      c.F[i] = f;
      c.C[i] = k === 0 ? f + hdr : Math.max(base + c.H, f + 2.3);
      c.fm[i] = c.pal.floor; c.wm[i] = c.pal.wall; c.cm[i] = c.pal.ceil; c.wat[i] = NOWATER;
    }
  }
}

// ------------------------------------------------------------------------------------------
// World
// ------------------------------------------------------------------------------------------
// what every open space of a cell has
const LAYERED = ['F', 'C', 'emi', 'fm', 'wm', 'cm', 'emc', 'hold'];

export class World {
  constructor(level, seed, ground = null, L = 0) {   // (ground, L: see `floor`)
    this.level = level;
    this.cfg = LEVELS[level];
    this.seed = ground ? hash(ground.seed, L, 909) : hash(seed >>> 0, this.cfg.salt ?? level, 77);
    this.L = L; this.lift = L * FLOOR; this.ground = ground || this;
    this.zones = new Map();
    this.byBlock = new Map();
    this.data = new Map();
    // blocks per exit region, and how many regions off one may have to look for the nearest way out. (Where ways out thicken, a region
    // is a quarter of the usual one, and most hold none)
    this.rg = this.cfg.thicken ? RG / 2 : this.cfg.rg || RG;
    this.look = this.cfg.thicken ? 4 : 2;
    this.away = this.cfg.away || [START_CLEAR, START_FAR];   // blocks from the start to its nearest way out
    this.startBlock = ground ? ground.startBlock : this._pickStart();   // (no way out right over the start either)
    this.rock = ground ? ground.rock : this.cfg.rock ? new Rock(this) : null;
    this.floors = new Map();
  }
  // Floor L of a level with floors: a world with a plan and exits of its own, L x FLOOR metres higher than
  // this one, in the same rock. (The start is on floor 0, which is the level itself)
  floor(L) {
    if (this.ground !== this) return this.ground.floor(L);
    if (!L || !this.rock) return this;
    let w = this.floors.get(L);
    if (w) this.floors.delete(L);   // (the one used longest ago goes first)
    else { w = new World(this.level, 0, this, L); if (this.floors.size >= 8) this.floors.delete(this.floors.keys().next().value); }
    this.floors.set(L, w);
    return w;
  }

  // the exit block of region (rx, rz), or null: one per region, except that there is none within
  // `away[0]` blocks of the start (so the way out is far, but exits are as rare as ever elsewhere)
  rawExitBlock(rx, rz) {
    if (this.cfg.exitAt) return this.cfg.exitAt(this, rx, rz);   // the level puts it somewhere of its own
    if (this.cfg.thicken) return this._thickened(rx, rz);
    const h = hash(this.seed, rx, rz, 101);
    return [rx * RG + (h % RG), rz * RG + ((h >>> 8) % RG)];   // (a level with regions of its own has `exitAt`)
  }
  // Ways out that grow commoner the further off they are from the start (`thicken`: blocks from the start to the middle of a
  // square of RG x RG, from which it has two of them, and four). Every square has one, where it would be anyway; the others
  // are half a square off it, along both axes or along one, so that no two in a square are ever side by side. rx, rz count quarters of a square
  _thickened(rx, rz) {
    const RX = rx >> 1, RZ = rz >> 1, h = hash(this.seed, RX, RZ, 101), a = h % RG, b = (h >>> 8) % RG, s = this.startBlock;
    const i = a ^ ((rx & 1) !== (a >> 1) ? 2 : 0), j = b ^ ((rz & 1) !== (b >> 1) ? 2 : 0);   // where this quarter's would be
    const off = (i !== a) + (j !== b);
    if (off) {
      if (!s) return null;   // (the start is picked from the ones that are there anyway)
      const d = Math.hypot((RX + .5) * RG - s[0] - .5, (RZ + .5) * RG - s[1] - .5), [two, four] = this.cfg.thicken;
      if (d < (off === 2 ? two : four)) return null;
    }
    return [RX * RG + i, RZ * RG + j];
  }
  exitBlock(rx, rz) {
    const e = this.rawExitBlock(rx, rz), s = this.startBlock;
    return !e || this._apart(e, s[0], s[1]) < this.away[0] ? null : e;
  }
  // how far (blocks) an exit is from the middle of block (bi, bj)
  _apart(e, bi, bj) { const o = ((this.cfg.exitSize || 1) - 1) / 2; return Math.hypot(e[0] + o - bi, e[1] + o - bj); }
  isExit(bi, bj) {
    const e = this.exitBlock(Math.floor(bi / this.rg), Math.floor(bj / this.rg));
    return !!e && e[0] === bi && e[1] === bj;
  }
  // the start is a block `away` blocks (about 135-165 m) from the nearest exit
  // that is left once the ones closer than that have been taken away (and, on a level with
  // `startable`, a block it allows)
  _pickStart() {
    if (this.cfg.begin) return this.cfg.begin(this);   // (the level finds a place itself)
    const exits = [], [clear, far] = this.away, n = this.cfg.thicken ? RG : this.rg, k = n / this.rg;
    for (let rz = -4 * k; rz < 5 * k; rz++) for (let rx = -4 * k; rx < 5 * k; rx++) { const e = this.rawExitBlock(rx, rz); if (e) exits.push(e); }
    const all = [];
    for (let bj = -n; bj < 2 * n; bj++) for (let bi = -n; bi < 2 * n; bi++) {
      let m = 99;
      for (const e of exits) { const d = this._apart(e, bi, bj); if (d >= clear) m = Math.min(m, d); }
      all.push([bi, bj, m]);
    }
    const ok = this.cfg.startable ? all.filter((c) => this.cfg.startable(this, c[0], c[1])) : all;
    let list = ok.filter((c) => c[2] <= far);
    if (!list.length) { const lo = Math.min(...ok.map((c) => c[2])); list = ok.filter((c) => c[2] <= lo + 0.3); }
    return list[hash(this.seed, 5, 5, 5) % list.length];
  }
  isStart(bi, bj) { return !this.L && this.startBlock[0] === bi && this.startBlock[1] === bj; }

  // where exactly the exit sits inside its block (local cells)
  exitSpot(bi, bj) { return this.cfg.exit.spot(hash(this.seed, bi, bj, 202)); }
  // world-space description of the exit of region (rx, rz), on this floor of rooms (L; null: cleared away around the
  // start). Nobody may write on it (the depth of the baths' pool was once overwritten)
  exitInfo(rx, rz) {
    const at = this.exitBlock(rx, rz);
    if (!at) return null;
    const [bi, bj] = at, { base } = this.zoneAt(bi, bj);
    return Object.freeze({ bi, bj, base, L: this.L, ...this.cfg.exit.place(this, bi, bj, base) });
  }
  // how far through its exit a body at (x, y, z) is
  exitProgress(e, x, y, z) { return e ? this.cfg.exit.through(e, x, y, z) : NONE; }

  groupPattern(gi, gj) {
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const bi = gi * 2 + i, bj = gj * 2 + j;
      if (this.isExit(bi, bj) || this.isStart(bi, bj) || (this.cfg.forced && this.cfg.forced(this, bi, bj))) return 0;
    }
    const h = hash(this.seed, gi, gj, 303) % 100, p = this.cfg.patterns;
    return h < p[0] ? 0 : h < p[0] + p[1] ? 1 : h < p[0] + p[1] + p[2] ? 2 : 3;
  }

  zoneAt(bi, bj) {
    const bk = bi + ',' + bj;
    let zd = this.byBlock.get(bk);
    if (zd) return zd;
    const plan = this.cfg.plan && this.cfg.plan(this, bi, bj);
    const gi = Math.floor(bi / 2), gj = Math.floor(bj / 2);
    const p = plan ? 0 : this.groupPattern(gi, gj);
    let bx = bi, bz = bj, bw = 1, bh = 1;
    if (plan) { bx = plan.bx; bz = plan.bz; bw = plan.bw; bh = plan.bh; }
    else if (p === 1) { bx = gi * 2; bz = gj * 2; bw = 2; bh = 2; }
    else if (p === 2) { bx = gi * 2; bw = 2; }
    else if (p === 3) { bz = gj * 2; bh = 2; }
    const key = bx + ',' + bz;
    zd = this.zones.get(key);
    if (!zd) { zd = this._makeZone(bx, bz, bw, bh, plan && plan.arch); this.zones.set(key, zd); }
    this.byBlock.set(bk, zd);
    return zd;
  }

  _makeZone(bx, bz, bw, bh, planned = null) {
    const cfg = this.cfg;
    const seed = hash(this.seed, bx, bz, 7);
    const r = makeRng(seed);
    const isExit = this.isExit(bx, bz), S = this.startBlock, isStart = !this.L && S[0] >= bx && S[0] < bx + bw && S[1] >= bz && S[1] < bz + bh;   // (the block of the start may be any of its zone's: `plan`)
    const big = bw * bh, si = big >= 4 ? 2 : big === 2 ? 1 : 0;
    let arch;
    if (isExit) arch = cfg.exitArch;
    else if (isStart) arch = cfg.startArch;
    else if (planned) arch = planned;
    else arch = (cfg.forced && cfg.forced(this, bx, bz)) || r.weighted(cfg.arch.map(([a, w]) => [a, SIZEW[a] ? w * SIZEW[a][si] : w]));
    const cx = bx + bw / 2, cz = bz + bh / 2;
    const base = cfg.base ? cfg.base(this, bx, bz, bw, bh) : Math.round(((vnoise(this.seed + 11, cx / 3.2, cz / 3.2) - 0.5) * 2 * cfg.levelAmp) / STEP) * STEP + 0;
    const H = Math.round(ARCH[arch].H(r, this.level, big) / STEP) * STEP;
    const pal = r.weighted(cfg.palettes);
    const mood = r();   // most places are evenly lit; some are failing
    const zd = {
      key: bx + ',' + bz, bx, bz, bw, bh, seed, arch, base, H, pal, isExit, isStart,
      lightCol: r.weighted(cfg.lightColW),
      E0: r.range(0.8, 1.25),
      lightP: mood < 0.2 ? r.range(0.25, 0.5) : r.range(0.6, 0.95),
      deadP: mood < 0.2 ? r.range(0.3, 0.6) : mood < 0.5 ? r.range(0.05, 0.2) : 0.03,
      flickP: mood < 0.3 ? r.range(0.08, 0.25) : r() < 0.25 ? 0.05 : 0,
      lsize: [2, 2], lwell: 0,
    };
    if (cfg.lamps) cfg.lamps(zd, r);
    if (arch === 'void') zd.deadP = 0;
    if (cfg.balls) zd.mix = r.weighted([[0, 46], [1, 12], [2, 11], [3, 12], [4, 9], [5, 10]]);   // which colours its balls are (balls.js)
    return zd;
  }

  // the lights at a point (global cells): 0 out, 1 failing, 2 on
  power(x, z) {
    const v = vnoise(this.seed + 977, x / OUTAGE.size, z / OUTAGE.size);
    return v < this.cfg.cuts ? 0 : v < this.cfg.cuts + OUTAGE.edge ? 1 : 2;
  }

  // portal on the W (side 0) or N (side 1) edge of block (bi, bj) — pure function of the edge
  // (a level with `portal` decides every edge itself)
  portal(bi, bj, side) {
    const cfg = this.cfg;
    const r = makeRng(hash(this.seed, bi, bj, 31 + side));
    if (cfg.portal) return cfg.portal(this, bi, bj, side, r) || { kind: 'none', pos: 0, w: 0 };
    const x = r();
    let tot = 0, acc = 0, pick = cfg.portals[cfg.portals.length - 1];
    for (const p of cfg.portals) tot += p[1];
    for (const p of cfg.portals) { acc += p[1]; if (x < acc / tot) { pick = p; break; } }
    const w = pick[2] === pick[3] ? pick[2] : r.int(pick[2], pick[3]);
    return { pos: r.int(16, B - 2 - w), w, kind: pick[0] };
  }

  // how low and how high the rooms of a zone go (metres; a level with rock round its rooms)
  bounds(zd) { return this.cfg.bounds(this, zd); }
  zonePortals(zd) {
    if (zd.ports) return zd.ports;
    const out = [];
    for (let j = 0; j < zd.bh; j++) {
      const bj = zd.bz + j;
      let p = this.portal(zd.bx, bj, 0);
      out.push({ ...p, side: 0, a: j * B + p.pos, blk: j, nb: this.zoneAt(zd.bx - 1, bj) });
      p = this.portal(zd.bx + zd.bw, bj, 0);
      out.push({ ...p, side: 1, a: j * B + p.pos, blk: j, nb: this.zoneAt(zd.bx + zd.bw, bj) });
    }
    for (let i = 0; i < zd.bw; i++) {
      const bi = zd.bx + i;
      let p = this.portal(bi, zd.bz, 1);
      out.push({ ...p, side: 2, a: i * B + p.pos, blk: i, nb: this.zoneAt(bi, zd.bz - 1) });
      p = this.portal(bi, zd.bz + zd.bh, 1);
      out.push({ ...p, side: 3, a: i * B + p.pos, blk: i, nb: this.zoneAt(bi, zd.bz + zd.bh) });
    }
    for (let k = out.length - 1; k >= 0; k--) if (!out[k].w) out.splice(k, 1);   // (a level may leave an edge shut: its `portal` says null)
    if (this.rock) {
      // (the gym has no walls and no doors of its own. Where a room looks onto it the wall is the room's,
      // on every side, and the doorway is near the middle of the block, at the room's own floor)
      const gym = zd.arch === 'climbing';
      for (let k = out.length - 1; k >= 0; k--) {
        const p = out[k], other = p.nb.arch === 'climbing';
        if (gym && other) { out.splice(k, 1); continue; }
        if (gym === other) continue;
        const r = makeRng(hash(this.seed, p.side < 2 ? zd.bx + (p.side ? zd.bw : 0) : zd.bx + p.blk, p.side < 2 ? zd.bz + p.blk : zd.bz + (p.side === 3 ? zd.bh : 0), 41 + (p.side >> 1)));
        const w = r.pick([3, 4, 6, 8, 10, 12]), room = gym ? p.nb : zd;
        p.rock = true; p.w = w; p.pos = r.int(18, 30 - w); p.a = p.blk * B + p.pos; p.kind = 'mouth';
        p.h = Math.min(r.pick([2.4, 3.2, 4.4]), Math.floor((room.H - 0.2) / STEP) * STEP);
      }
    }
    for (const p of out) {
      const rise = p.rock ? 0 : p.nb.base - zd.base;
      p.climb = !!this.cfg.climbs && Math.abs(rise) > CLIMB_OVER;   // (too far apart for a flight of stairs)
      p.n = !p.climb && (p.side === 0 || p.side === 2) ? stairsCount(rise) : 0;
      if (this.cfg.joints) this.cfg.joints.join(this, zd, p);
    }
    if (this.cfg.stairs) this.cfg.stairs.ports(this, zd, out);   // (it has staircases of its own between two heights)
    if (this.rock || this.cfg.joints) zd.ports = out;
    return out;
  }

  getData(zd) {
    let d = this.data.get(zd.key);
    if (d) { this.data.delete(zd.key); this.data.set(zd.key, d); return d; }
    d = this._generate(zd);
    this.data.set(zd.key, d);
    if (this.data.size > 110) this.data.delete(this.data.keys().next().value);
    return d;
  }

  _generate(zd) {
    const cfg = this.cfg, gym = !!this.rock && zd.arch === 'climbing';
    const c = new Ctx(this, zd);
    const r = makeRng(hash(zd.seed, 5));
    const { W, D, base } = c;
    const ports = this.zonePortals(zd);
    c.ports = ports;
    if (cfg.open) {
      // no walls between zones (`band`: how much of each side, W E N S, the level keeps for itself)
      const k = cfg.band(this, zd);
      for (let z = 0; z < D; z++) for (let x = 0; x < W; x++)
        if (x < k[0] || W - 1 - x < k[1] || z < k[2] || D - 1 - z < k[3]) c.keep[x + z * W] = 1;
    } else if (!gym) for (const p of ports) {
      if (p.j) cfg.joints.reserve(c, p);
      else if (p.side === 0) c.markKeep(1, p.a - 2, p.n + 4, p.a + p.w + 2);
      else if (p.side === 1) c.markKeep(W - (p.rock ? 4 : 3), p.a - 2, W, p.a + p.w + 2);
      else if (p.side === 2) c.markKeep(p.a - 2, 1, p.a + p.w + 2, p.n + 4);
      else c.markKeep(p.a - 2, D - (p.rock ? 4 : 3), p.a + p.w + 2, D);
    }
    // (a room's outside walls to the east and south, where there is no neighbour to have them)
    const shut = () => { if (this.rock && !gym) for (const p of ports) if (p.rock && p.side & 1) for (let t = p.blk * B; t < p.blk * B + B; t++) c.setSolid(p.side < 2 ? W - 1 : t, p.side < 2 ? t : D - 1); };
    shut();
    if (cfg.stairs) cfg.stairs.reserve(c);
    const shield = () => { if (c.bar) for (let i = 0; i < W * D; i++) if (c.bar[i]) c.setSolid(i % W, (i / W) | 0); };
    shield();
    ARCH[zd.arch].gen(c, r);
    shut(); shield();
    if (c.bar) c.pending = c.pending.filter((l) => !c.barred(l.x, l.z, l.x + l.w, l.z + l.d));
    // vestibules stay clear and level
    if (!gym) for (let i = 0; i < W * D; i++) if (c.keep[i]) {
      c.F[i] = base; c.C[i] = base + c.H; c.dd[i] = 0; c.fm[i] = c.pal.floor; c.wm[i] = c.pal.wall; c.cm[i] = c.pal.ceil; c.wat[i] = NOWATER; if (c.bal) c.bal[i] = NOWATER;
      const held = c.hold ? c.hold[i] : 0;   // (a wall beside it may be the way up from it)
      c.bare(i);
      if (held) { c.hold[i] = held; c.wm[i] = c.pal.climb; }
    }
    if (gym) c.keep.fill(1);
    else if (!cfg.open) {
      shut();   // (the vestibules reach the edge)
      for (let z = 0; z < D; z++) c.setSolid(0, z);
      for (let x = 0; x < W; x++) c.setSolid(x, 0);
      for (const p of ports) doorway(c, p);
    }
    if (cfg.stairs) cfg.stairs.build(c, r);
    if (cfg.post) cfg.post(c, r);
    const fd = cfg.fakeDoors[zd.arch];
    if (fd) fakeDoors(c, r, fd);
    if (cfg.furnish) cfg.furnish(c, makeRng(hash(zd.seed, 842)));
    if (!cfg.crowded) thinOut(c, hash(zd.seed, 843));
    const lights = this._lights(c, r);
    if (c.soft) settle(c);
    // (under a roof that is not flat, a cell goes up to where that is: stadium-roof.js)
    if (c.roof) for (const q of [c, ...(c.decks || [])]) for (let i = 0; i < W * D; i++) if (q.F[i] < 5000) q.C[i] = Math.max(q.F[i] + 0.5, Math.min(q.C[i], roofAt(c.roof, (c.gx0 + i % W + 0.5) * CELL, (c.gz0 + Math.floor(i / W) + 0.5) * CELL)));
    let upto;
    if (c.decks) { upto = 0; while (upto < c.decks.length && c.decks[upto].F.some((f) => f < 5000)) upto++; }
    return {
      upto, zd, W, D, gx0: c.gx0, gz0: c.gz0, F: c.F, C: c.C, fm: c.fm, wm: c.wm, cm: c.cm, wat: c.wat, emi: c.emi, emc: c.emc, dd: c.dd,
      hold: c.hold, decks: c.decks,
      keep: c.keep, lights, props: c.props, marks: c.marks, falls: c.falls, bal: c.bal, slides: c.slides, grown: c.grown, built: c.built, thin: c.thin, mute: c.mute, bed: c.bed, toys: c.toys, belts: c.belts, flaps: c.flaps, shut: c.shut, soft: c.soft, G: c.G, ports, H: c.H, spawn: c.spawn || null, roof: c.roof || null,
    };
  }

  // The lights an archetype asked for (`pending`), those there turns out to be room for: marks the cells their fixtures are in, and
  // returns what they give. (r: the zone's own)
  _lights(c, r) {
    const { zd, W, D } = c;
    const lights = [];
    for (const l of c.pending) {
      // a ghost is light without a fixture: it comes from somewhere (under water, out of a hole)
      if (l.ghost) {
        const col = l.col === undefined ? zd.lightCol : l.col;
        lights.push({ x: c.gx0 + l.x + l.w / 2, z: c.gz0 + l.z + l.d / 2, y: l.y, pow: zd.E0 * (l.E || 1) * 5, col, flick: false, omni: true, high: !!l.high });
        continue;
      }
      // one that hangs from the structure of a stadium's roof, at height `hung`: the fixture is a part of that (stadium-roof.js)
      if (l.hung) {
        const i = c.i(l.x, l.z), f = c.F[i], X = c.gx0 + l.x + l.w / 2, Z = c.gz0 + l.z + l.d / 2, on = zd.isStart || zd.isExit ? 2 : this.power(X, Z), col = l.col === undefined ? zd.lightCol : l.col;
        const dead = l.dead ?? (r() < zd.deadP || !on), flick = !dead && (l.flick ?? (r() < zd.flickP || (on === 1 && r() < 0.5)));
        c.roof.lamps.push([X * CELL, Z * CELL, l.hung, dead ? 0 : flick ? 2 : 1, col]);
        if (!dead && f < 5000) lights.push({ x: X, z: Z, y: l.hung, pow: zd.E0 * (l.E || 1) * (l.hung - c.base) ** 2, col, flick, omni: false });
        continue;
      }
      // (`up`: the space it hangs in, 0 for the first)
      const up = c.decks ? +(l.up || 0) : 0, d = up ? c.decks[up - 1] : c, above = c.decks && c.decks[up];
      const FF = d.F, CC = d.C, EM = d.emi, EC = d.emc;
      let ok = true, C0 = null, F0 = -1e9, W0 = -1e9, decked = false;
      for (let z = l.z; z < l.z + l.d && ok; z++) for (let x = l.x; x < l.x + l.w; x++) {
        if (x < 1 || z < 1 || x >= W || z >= D) { ok = false; break; }
        const i = c.i(x, z);
        if (FF[i] > 5000 || CC[i] - FF[i] < 2.1 || EM[i] > 0) { ok = false; break; }
        if (C0 === null) C0 = CC[i]; else if (Math.abs(CC[i] - C0) > 1e-3) { ok = false; break; }
        if (l.floor && F0 > -1e8 && Math.abs(FF[i] - F0) > 1e-3) { ok = false; break; }
        F0 = Math.max(F0, FF[i]);
        if (!up && c.wat[i] > FF[i]) W0 = Math.max(W0, c.wat[i]);
        if (above && above.F[i] < 5000) decked = true;
      }
      if (!ok) continue;
      let dead = l.stay ? false : l.dead === undefined ? r() < zd.deadP : l.dead;
      let flick = !dead && (l.flick === undefined ? r() < zd.flickP : l.flick);
      if (!dead && !l.stay && !zd.isStart && !zd.isExit) {
        const x = c.gx0 + l.x, z = c.gz0 + l.z, on = this.power(x, z);
        if (on === 0) dead = true;
        else if (on === 1 && frand(zd.seed, l.x, l.z, 978) < 0.5) flick = true;
        if (dead) flick = false;
      }
      const col = l.col === undefined ? zd.lightCol : l.col;
      const well = l.floor || decked ? 0 : l.well || 0;   // no light well through a deck
      for (let z = l.z; z < l.z + l.d; z++) for (let x = l.x; x < l.x + l.w; x++) {
        const i = c.i(x, z);
        if (well) CC[i] += well;
        if (l.bare) continue;   // (what shines is built: softplay.js)
        EM[i] = dead ? 0.045 : (l.emi || 3.2) * (l.floor ? 0.6 : 1);
        EC[i] = col | (l.floor ? 64 : 0) | (flick ? 128 : 0);
      }
      if (dead) continue;
      const area = Math.sqrt((l.w * l.d) / 4);
      if (l.floor) lights.push({ x: c.gx0 + l.x + l.w / 2, z: c.gz0 + l.z + l.d / 2, y: F0 + 0.4, pow: zd.E0 * (l.E || 1) * 5, col, flick, omni: true });
      else {
        // (a light is as strong as its height over the floor asks; over deep water, count no more than 2.7 m of the water)
        const y = C0 + well * 0.5, h = Math.max(1.6, y - Math.max(F0, W0 - 2.7));
        lights.push({ x: c.gx0 + l.x + l.w / 2, z: c.gz0 + l.z + l.d / 2, y, pow: zd.E0 * (l.E || 1) * h * h * (0.75 + 0.25 * area), col, flick, omni: false });
      }
    }
    return lights;
  }

  // copy a rectangle of cells (global cell coords) out of the zone cache
  fillRegion(x0, z0, w, h) {
    const n = w * h, climbs = !!(this.cfg.climbs || this.cfg.joints);
    const space = () => ({
      F: new Float32Array(n), C: new Float32Array(n), emi: new Float32Array(n), fm: new Uint8Array(n), wm: new Uint8Array(n), cm: new Uint8Array(n),
      emc: new Uint8Array(n), hold: climbs ? new Uint8Array(n) : null,
    });
    const out = {
      x0, z0, w, h, props: [], marks: [], belts: [], ...space(), shut: this.cfg.belts ? new Uint8Array(n) : null, soft: null, G: null, thin: [], mute: null, bed: null, wat: new Float32Array(n), dd: new Uint8Array(n), bal: this.cfg.balls ? new Float32Array(n) : null,
      decks: this.cfg.layers > 1 ? Array.from({ length: this.cfg.layers - 1 }, space) : null,
    };
    // (most zones have nothing upstairs: `upto`, how many decks there is anything in)
    if (out.decks) for (const s of out.decks) { s.F.fill(SOLID); s.C.fill(SOLID); }
    const b0 = Math.floor(x0 / B), b1 = Math.floor((x0 + w - 1) / B), c0 = Math.floor(z0 / B), c1 = Math.floor((z0 + h - 1) / B);
    for (let bj = c0; bj <= c1; bj++) for (let bi = b0; bi <= b1; bi++) {
      const d = this.getData(this.zoneAt(bi, bj));
      const xa = Math.max(x0, bi * B), xb = Math.min(x0 + w, bi * B + B);
      const za = Math.max(z0, bj * B), zb = Math.min(z0 + h, bj * B + B);
      // Exactly once per intersected zone, even across a block seam.
      if (bi === Math.max(b0, d.zd.bx) && bj === Math.max(c0, d.zd.bz)) { out.props.push(...d.props); if (d.marks.length) out.marks.push(...d.marks); if (d.belts.length) out.belts.push(...d.belts); }
      const len = xb - xa;
      if (d.thin) for (const [i, list] of d.thin) { const x = d.gx0 + i % d.W, z = d.gz0 + Math.floor(i / d.W); if (x >= xa && x < xb && z >= za && z < zb) out.thin.push([x - x0 + (z - z0) * w, list]); }
      for (let z = za; z < zb; z++) {
        const s = xa - d.gx0 + (z - d.gz0) * d.W, t = xa - x0 + (z - z0) * w;
        for (const k of LAYERED) if (out[k]) out[k].set(d[k].subarray(s, s + len), t);
        out.wat.set(d.wat.subarray(s, s + len), t); if (out.bal) out.bal.set(d.bal.subarray(s, s + len), t); if (out.shut) out.shut.set(d.shut.subarray(s, s + len), t); out.dd.set(d.dd.subarray(s, s + len), t);
        if (d.soft) { if (!out.soft) { out.soft = new Uint8Array(n); out.G = new Float32Array(n * 4); } out.soft.set(d.soft.subarray(s, s + len), t); out.G.set(d.G.subarray(s * 4, (s + len) * 4), t * 4); }
        if (d.mute) { if (!out.mute) out.mute = new Float32Array(n).fill(NOWATER); out.mute.set(d.mute.subarray(s, s + len), t); }
        if (d.bed) { if (!out.bed) out.bed = new Uint8Array(n); out.bed.set(d.bed.subarray(s, s + len), t); }
        if (out.decks) for (let q = 0; q < d.upto; q++) for (const k of LAYERED) if (out.decks[q][k]) out.decks[q][k].set(d.decks[q][k].subarray(s, s + len), t);
      }
    }
    return out;
  }

  lightsIn(x0, z0, x1, z1) {
    const out = [], seen = new Set();
    const b0 = Math.floor(x0 / B), b1 = Math.floor((x1 - 1) / B), c0 = Math.floor(z0 / B), c1 = Math.floor((z1 - 1) / B);
    for (let bj = c0; bj <= c1; bj++) for (let bi = b0; bi <= b1; bi++) {
      const zd = this.zoneAt(bi, bj);
      if (seen.has(zd.key)) continue;
      seen.add(zd.key);
      for (const l of this.getData(zd).lights) if (l.x >= x0 && l.x < x1 && l.z >= z0 && l.z < z1) out.push(l);
    }
    return out;
  }

  // a quiet place to wake up in
  findStart() {
    const [bi, bj] = this.startBlock;
    const zd = this.zoneAt(bi, bj), d = this.getData(zd);
    const yaw = frand(this.seed, 9, 9, 9) * Math.PI * 2;
    if (this.cfg.start === 'pool') {
      return { x: (d.gx0 + 31) * CELL, z: (d.gz0 + 30) * CELL, y: zd.base + 15, yaw, falling: true };   // inside the dark shaft above the pool
    }
    if (this.cfg.start === 'hall') return hallStart(this, bi, bj, d);   // in the middle of a hallway, facing down it
    // in a house, or before the door of a small one, wherever the archetype put you (`face`: looking the way it says, whichever
    // way you were looking before)
    if (['house', 'field', 'belt'].includes(this.cfg.start) && d.spawn) return { ...d.spawn, falling: false, face: true };
    const free = (x, z) => x > 0 && z > 0 && x < d.W && z < d.D && Math.abs(d.F[x + z * d.W] - zd.base) < 0.01 && d.C[x + z * d.W] - zd.base >= 2.2;
    const ok = (x, z) => {
      for (let b = -1; b < 3; b++) for (let a = -1; a < 3; a++) if (!free(x + a, z + b)) return false;
      return true;
    };
    // Prefer a broad view into the lattice over the single longest ray, which
    // can thread the corner of a door. Keep the start near the block centre.
    let best = -Infinity, start;
    const directions = 32, depth = new Float32Array(directions);
    for (let z = 12; z <= 34; z += 2) for (let x = 12; x <= 34; x += 2) {
      if (!ok(x, z)) continue;
      for (let k = 0; k < directions; k++) {
        const a = k * Math.PI / 16, sx = -Math.sin(a), sz = -Math.cos(a);
        let t = 0;
        while (t < 38 && free(Math.floor(x + 1 + sx * t), Math.floor(z + 1 + sz * t))) t += .5;
        depth[k] = t;
      }
      for (let k = 0; k < directions; k++) {
        let score = -.68 * Math.hypot(x - 23, z - 23);
        for (let i = -4; i <= 4; i++) score += Math.min(20, depth[(k + i + directions) % directions]) * (1 - .12 * Math.abs(i));
        if (score <= best) continue;
        best = score;
        start = { x: (d.gx0 + x + 1) * CELL, z: (d.gz0 + z + 1) * CELL, y: zd.base, yaw: k * Math.PI / 16, falling: false };
      }
    }
    if (start) return start;
    return { x: (d.gx0 + 24) * CELL, z: (d.gz0 + 24) * CELL, y: zd.base, yaw, falling: false };
  }
}
