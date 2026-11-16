# Agent guide — Liminal Fable

A short first-person liminal-space game in three.js. Four endless procedural levels (carpet
offices, tiled baths, a shopping mall, a housing estate); each hides a rare exit. No assets:
geometry, textures, lighting and audio are all generated at runtime.
No build step, no dependencies beyond the vendored `vendor/three.module.min.js` (r170).

## Design philosophy

Read this before changing anything; most "obvious improvements" violate one of these.

1. **The game speaks for itself.** The only text is the controls screen and the final
   "thank you for playing". No title, HUD, markers, objectives, prompts, tutorials or pickups.
   The player is guided by light and sound alone (the pit sits in a dead-lit room and drones;
   the stair glows and hums a chord; the escalator is the one thing still running; the house
   is the one with every light on, and the tune is coming from it).
2. **Nothing video-gamey.** Exits are places, not objects: a hole in the carpet, a stair into
   light. No glowing collectibles, no enemies, no jump, no inventory. Transitions are physical
   (you fall; you climb) and fade through black or white.
3. **Never author a level by hand.** Everything derives from `(seed, coordinates)` through hashes.
   New content means a new archetype or a new rule, never a placed room.
4. **Not boring, not repetitive.** Variety comes from zone archetypes, height (stairs, terraces,
   basins, tall halls), per-zone palettes and lighting moods (some zones are failing or dark),
   and portals of very different widths. A new idea should add a *kind* of space, not a prop.
   Each level must also *generate* differently, not just look different: the baths have no
   doors and round or curved plans, the mall is flat with two storeys, the estate has no zone
   walls at all. A new level should bend the generator's rules, not re-skin the old ones.
5. **Mundane materials, wrong proportions.** Liminal means familiar finishes (carpet, wallpaper,
   ceiling tiles, pool tile) in spaces that are too big, too empty, too regular or pointless
   (stairs to the ceiling, doors that do not open, a room inside a dark hall, a street under a
   painted sky).
6. **Always completable, never a trap.** Every zone must connect all its portals on foot, and
   anything you can drop into must be walkable back out of (the exit pit excepted). This is
   enforced by test, not by hope — see "Rules that keep it safe".
7. **Atmosphere is half the game.** Sound is synthesised and reactive (hum follows nearby
   lights, reverb follows ceiling height, footsteps follow the surface). Keep it quiet, sparse
   and slightly uneasy. No music beyond the faint far-away tune on level 0, and the same tune
   heard clearly, coming from the exit house, on the last level.

## Run, test, look

```
node serve.mjs            # http://localhost:5173 (ES modules + worker need http, not file://)
npm test                  # generator checks: portals connected, no traps (must stay green)
npm run dist              # copies the game into dist/
node test/gen.test.mjs 14 2,3                           # larger radius, only levels 2 and 3
node test/gen.test.mjs dump <level> <bi> <bj> [seed]    # ASCII map of the zone at a block
                                                        # (two-storey levels also print the upper floor)
node test/gen.test.mjs find <level> <archetype> [seed]  # blocks where an archetype occurs
```

URL params: `?seed=N` fixes the world, `?level=0..3` picks the level, `?debug=1` plays
without pointer lock and is meant for automation. `window.__game` exposes
`state, player, chunks, audio, keys, logic, nearestExit(), tp(x, z, yaw, pitch), loadLevel(n),
finish()`.

Headless visual checks work with Playwright's Chromium and software GL
(`--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`). It is very slow (a few
fps), so allow long waits. To look at a far place: set `player.x/z`, wait for chunks to load,
then call `tp()` (it returns false while chunks are missing). Do not leave the player inside
solid matter between those steps for long — collision will slide it away.

Audio cannot be verified headlessly beyond "no errors"; say so rather than claiming it sounds right.

## Map of the code

| File | Role |
| --- | --- |
| `src/rng.js` | Integer hash, seeded RNG, value noise. Everything deterministic comes from here. |
| `src/genlib.js` | Shared generator pieces: constants, `Ctx` (the per-zone drawing context), distance field, `walkable`, `fillTraps`. |
| `src/worldgen.js` | Pure generator: `LEVELS` config, zones, portals, shared archetypes, exits and exit progress, start. No three.js. |
| `src/arch-baths.js` | Level 1 archetypes: round baths, canals, curved halls, cistern. |
| `src/arch-mall.js` | Level 2 archetypes: atrium, department store, the descending escalator. |
| `src/arch-estate.js` | Level 3 archetypes: streets of houses, close, green, car park, hall, the lit house; `streets` post-pass. |
| `src/chunkgen.js` | Per-block light baking (per storey) and meshing into typed arrays. Pure. |
| `src/worker.js` | Thin worker shell around the two files above. |
| `src/chunks.js` | Main-thread streaming of blocks (radius 3), mesh creation, cell lookup for collision. Falls back to main-thread generation if the worker fails. |
| `src/player.js` | Circle-vs-cells walker: slide, step up ≤ 0.32 m, fall, water, footstep events; picks the storey it has room in. |
| `src/materials.js` | World and water shaders, per-level look (`LOOK`; `sky` makes the SKY layer self-lit). |
| `src/textures.js` | Paints the 20-layer array texture per level (only the current level's is kept alive). |
| `src/post.js` | HDR target → bloom → grade, grain, vignette, tone map. |
| `src/audio.js` | All sound (WebAudio synthesis). |
| `src/main.js` | Boot, input, level switching, exit triggers, fades, per-frame glue. |
| `test/gen.test.mjs` | Walkability analysis of generated zones, both storeys. |

## The four levels

| # | Place | Generator rules it bends | Exit |
| --- | --- | --- | --- |
| 0 | Carpet, wallpaper, tubes | Lattice of rooms behind doors | A pit in a dead-lit room (`pitroom`), you fall |
| 1 | Tile, water, daylight wells | No doors: wide openings only; round, canal and curved archetypes (`baths`, `canals`, `meander`, `cistern`) | A stair climbing into white (`ascent`) |
| 2 | Shopping mall after hours | Flat (`levelAmp` 0) with **two storeys**: the upper deck crosses zone walls where a portal has `up`; shops, voids, escalators | The one escalator that goes down (`descent`), fade to black |
| 3 | Housing estate at night | **No zone walls** (`open`): a road on every zone edge; houses stand inside the hall under a painted sky | The one house with every light on (`home`), fade to white; last level, calls `finish()` |

`LEVELS[n]` also carries the level's portal table, group-pattern weights, `start` mode
(`floor`, `pool`, `road`), optional `archPal` (per-archetype palettes), `post` (a pass run after
all portals are carved) and, for two-storey levels, `layers`, `upper` (deck height) and `upP`
(chance a portal carries the deck).

## World model (the one idea to understand)

The world is an infinite field of **0.5 m cells**. Each cell has a floor `F` and a ceiling
`C`; matter is everything outside `[F, C]`. A solid cell is `F = C = SOLID (1e4)`. Walls, stairs
(0.2 m rise per cell), pits, windows (`F = base+1, C = base+2`), door headers (low `C`), pools
and light wells (raised `C`) are all just F/C patterns. The mesher draws a wall strip wherever
two neighbours' open space does not cover a cell's own, so any pattern renders consistently.

On levels with `layers` a cell may also have a **second open interval `[F2, C2]` above the
first** (with `fm2/wm2/cm2/emi2/emc2`): the first interval ends under a slab (`SLAB` 0.4 m), the
second is a gallery, bridge, roof or upper room. Still no free overhangs beyond that. Use
`c.deck(x, z, f2, c2)` to add one, `c.single(x, z, f, c)` to reset a cell to one interval, and
`setSolid` clears both. Lights take `up: true` for the upper interval. A cell's storey is
chosen by the player's height, so keep storeys at least `HEIGHT` (1.75 m) tall.
The light baker treats the two intervals as separate spaces that are lit and
diffused together only where they overlap in height.

Hierarchy: **block** (48 cells, 24 m) → **zone** (1×1, 2×1, 1×2 or 2×2 blocks) → **archetype**.

- Zone properties (`_makeZone`) are a cheap pure function: archetype, base level (noise,
  multiples of 0.2 m), ceiling height, palette, light mood. Neighbours read them without
  generating each other.
- **Portals** are a pure function of a block edge (`portal(bi, bj, side)`). Wall ownership: a
  zone owns the walls on its local column 0 and row 0 (its W and N sides); E and S walls belong
  to the neighbours. The owner carves the door and, if levels differ, a stair vestibule running
  inward. Portal spans start at ≥ 16 cells along the edge so vestibules never collide.
- The **keep mask** reserves vestibules and mouths. Archetypes may write anywhere; keep cells are
  reset to flat base floor afterwards. Anything an archetype builds must be reachable from keep.
- Cells `[18, 44)²` of a single-block zone are always keep-free — exits live there.
- **Exits**: one per 5×5-block region (`exitBlock`); the exit block and the start block are
  forced to be 1×1 zones with dedicated archetypes (`pitroom`/`ascent`/`descent`/`home` and
  `maze`/`startpool`/`atrium`/`lots`). `exitSpot` / `exitInfo` are pure, so the main thread
  knows exit positions without generating, and `World.exitProgress(exit, x, y, z)` says how far
  through the exit a body is (fade amount, white or black, done) so `main.js` has no per-level
  exit code.
- **Open levels** (`open: true`, the estate): there is no wall on zone edges. Instead the outer
  `road` cells of every zone are keep, so streets line up between neighbours, and archetypes
  build in the interior. Portals are still computed but only used by the test.

Per-cell data besides F/C: `fm/wm/cm` (texture layer for floor/wall/ceiling — wall faces use the
layer of the *open cell that sees them*, so each room paints its own side), `wat` (water level),
`emi/emc` (light panel emission, colour index, flags 64 = on the floor, 128 = flickers),
`dd` (fake-door faces). Texture layer numbers are shared by convention across levels
(`LAYER` in genlib; 5 plaster, 8 door, 9 dark, 10 special, 11 sky, 15 light panel); the rest are
per level (see `paint` in textures.js).

## Rules that keep it safe

`npm test` models the player as a 2×2-cell footprint (radius 0.28 m cannot pass a 1-cell gap) and
checks, per zone: all portals mutually reachable, and every node reachable by generous moves can
walk back. On two-storey levels a node is a footprint *on one storey*; you can only change
storey where the two spaces are not both present in a shared cell (i.e. by stairs or escalator,
never through a deck), and every upper landing (a portal with `up`) must have a way down.
Things learned the hard way:

- Passages must be **≥ 2 cells wide**. Adjacent cells are climbable up to 0.3 m; generated steps
  are 0.2 (0.25 on the ascent stair).
- Stairs cut into a platform or basin need two cells of untouched floor around them, or two
  flights can wall off a pocket (see `ARCH.plinths`).
- For free-form height, make the field 1-step Lipschitz (see the min-plus envelope in
  `ARCH.hills`) or derive it from a distance field (`ARCH.terrace`); both are walkable by
  construction.
- Round shapes: give each ring of a dome or pool one riser (`ceil(R - dist)`), which is
  walkable by construction. Free-form water or sunken areas can use `fillTraps` to fill back
  anything a 2×2 footprint could not leave.
- Anything with sheer sides (canals) needs a ford: a place where the bed rises in risers.
- After touching `worldgen.js` or an `arch-*.js` file, run `npm test` (pass a larger radius, e.g. `node
  test/gen.test.mjs 14`, for more coverage) and dump a few zones to look at them.

## Adding things

- **Archetype**: add `X.name = { H(r, level, blocks), gen(c, r) }` in the level's `arch-*.js`
  file (or `ARCH` in worldgen for shared ones), give it a weight in `LEVELS[n].arch` (and an
  entry in `SIZEW` if it should prefer big or small zones). Use `c.keep`/`c.anyKeep` to stay out
  of vestibules, `c.panel`/`c.lightGrid` for fixtures (validated later), `addWater` where there
  is water.
- **Level**: add an entry to `LEVELS` (worldgen), `LOOK` and a `UV_SCALE` row plus a `paint`
  branch (materials, textures), `AMBIENT`/`BOUNCE`/`GAIN` entries in chunkgen, an ambience
  branch and event set in `audio` (plus its per-level arrays in `update`: cue gain, reverb, event timing), a `SURFACE` row in `main.js`,
  and `exitInfo`/`exitSpot`/`exitProgress` cases in `World` for how its exit is passed. The last level's exit calls `finish()` (main.js does it
  from `LEVELS.length`).
- **Surface**: paint a free layer in `textures.js` (up to `NL` = 20), set its scale in
  `UV_SCALE`, and map it to a footstep kind in `SURFACE` if it should not sound `hard`.

## Conventions and pitfalls

- Plain ES modules, no bundler, no TypeScript. `worldgen.js` and `chunkgen.js` must stay free of
  three.js and DOM so they run in the worker and in Node.
- Lighting is baked per block from fixtures within 13 m; there are no runtime lights. Brightness
  is tuned by `GAIN`/`AMBIENT`/`BOUNCE` in chunkgen and `exposure` in `LOOK`. Level 0 is meant to
  be dingy, not bright.
- Keys use `event.code` (physical position), so WASD and ZQSD both work unchanged.
- Coordinates: world metres = cells × 0.5; y is up; yaw 0 looks toward −z.
- Changing how hashes are consumed changes every world; that is fine, but re-run the tests.
