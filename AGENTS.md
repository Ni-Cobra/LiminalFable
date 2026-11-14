# Agent guide — Liminal Fable

A short first-person liminal-space game in three.js. Two endless procedural levels; each hides a
rare exit. No assets: geometry, textures, lighting and audio are all generated at runtime.
No build step, no dependencies beyond the vendored `vendor/three.module.min.js` (r170).

## Design philosophy

Read this before changing anything; most "obvious improvements" violate one of these.

1. **The game speaks for itself.** The only text is the controls screen and the final
   "thank you for playing". No title, HUD, markers, objectives, prompts, tutorials or pickups.
   The player is guided by light and sound alone (the pit sits in a dead-lit room and drones;
   the stair glows and hums a chord).
2. **Nothing video-gamey.** Exits are places, not objects: a hole in the carpet, a stair into
   light. No glowing collectibles, no enemies, no jump, no inventory. Transitions are physical
   (you fall; you climb) and fade through black or white.
3. **Never author a level by hand.** Everything derives from `(seed, coordinates)` through hashes.
   New content means a new archetype or a new rule, never a placed room.
4. **Not boring, not repetitive.** Variety comes from zone archetypes, height (stairs, terraces,
   basins, tall halls), per-zone palettes and lighting moods (some zones are failing or dark),
   and portals of very different widths. A new idea should add a *kind* of space, not a prop.
5. **Mundane materials, wrong proportions.** Liminal means familiar finishes (carpet, wallpaper,
   ceiling tiles, pool tile) in spaces that are too big, too empty, too regular or pointless
   (stairs to the ceiling, doors that do not open, a room inside a dark hall).
6. **Always completable, never a trap.** Every zone must connect all its portals on foot, and
   anything you can drop into must be walkable back out of (the exit pit excepted). This is
   enforced by test, not by hope — see "Rules that keep it safe".
7. **Atmosphere is half the game.** Sound is synthesised and reactive (hum follows nearby
   lights, reverb follows ceiling height, footsteps follow the surface). Keep it quiet, sparse
   and slightly uneasy. No music beyond the faint far-away tune on level 0.

## Run, test, look

```
node serve.mjs            # http://localhost:5173 (ES modules + worker need http, not file://)
npm test                  # generator checks: portals connected, no traps (must stay green)
npm run dist              # copies the game into dist/
node test/gen.test.mjs dump <level> <bi> <bj> [seed]    # ASCII map of the zone at a block
node test/gen.test.mjs find <level> <archetype> [seed]  # blocks where an archetype occurs
```

URL params: `?seed=N` fixes the world, `?level=1` starts on the second level, `?debug=1` plays
without pointer lock and is meant for automation. `window.__game` exposes
`state, player, chunks, audio, keys, logic, nearestExit(), tp(x, z, yaw, pitch), finish()`.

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
| `src/worldgen.js` | Pure generator: levels config, zones, portals, archetypes, exits, start. No three.js. |
| `src/chunkgen.js` | Per-block light baking and meshing into typed arrays. Pure. |
| `src/worker.js` | Thin worker shell around the two files above. |
| `src/chunks.js` | Main-thread streaming of blocks (radius 3), mesh creation, cell lookup for collision. Falls back to main-thread generation if the worker fails. |
| `src/player.js` | Circle-vs-cells walker: slide, step up ≤ 0.32 m, fall, water, footstep events. |
| `src/materials.js` | World and water shaders, per-level look (`LOOK`). |
| `src/textures.js` | Paints the 16-layer array texture per level. |
| `src/post.js` | HDR target → bloom → grade, grain, vignette, tone map. |
| `src/audio.js` | All sound (WebAudio synthesis). |
| `src/main.js` | Boot, input, level switching, exit triggers, fades, per-frame glue. |
| `test/gen.test.mjs` | Walkability analysis of generated zones. |

## World model (the one idea to understand)

The world is an infinite heightfield of **0.5 m cells**. Each cell has a floor `F` and a ceiling
`C`; matter is everything outside `[F, C]`. A solid cell is `F = C = SOLID (1e4)`. There are no
overhangs. Walls, stairs (0.2 m rise per cell), pits, windows (`F = base+1, C = base+2`), door
headers (low `C`), pools and light wells (raised `C`) are all just F/C patterns. The mesher draws
a wall strip wherever two neighbours' intervals differ, so any pattern renders consistently.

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
  forced to be 1×1 zones with dedicated archetypes (`pitroom`, `ascent`, `startpool`).
  `exitSpot` / `exitInfo` are pure, so the main thread knows exit positions without generating.

Per-cell data besides F/C: `fm/wm/cm` (texture layer for floor/wall/ceiling — wall faces use the
layer of the *open cell that sees them*, so each room paints its own side), `wat` (water level),
`emi/emc` (light panel emission, colour index, flags 64 = on the floor, 128 = flickers),
`dd` (fake-door faces). Texture layer numbers are shared by convention across levels
(`LAYER` in worldgen; 8 door, 9 dark, 10 special, 15 light panel).

## Rules that keep it safe

`npm test` models the player as a 2×2-cell footprint (radius 0.28 m cannot pass a 1-cell gap) and
checks, per zone: all portals mutually reachable, and every node reachable by generous moves can
walk back. Things learned the hard way:

- Passages must be **≥ 2 cells wide**. Adjacent cells are climbable up to 0.3 m; generated steps
  are 0.2 (0.25 on the ascent stair).
- Stairs cut into a platform or basin need two cells of untouched floor around them, or two
  flights can wall off a pocket (see `ARCH.plinths`).
- For free-form height, make the field 1-step Lipschitz (see the min-plus envelope in
  `ARCH.hills`) or derive it from a distance field (`ARCH.terrace`); both are walkable by
  construction.
- After touching `worldgen.js`, run `npm test` (pass a larger radius, e.g. `node
  test/gen.test.mjs 14`, for more coverage) and dump a few zones to look at them.

## Adding things

- **Archetype**: add `ARCH.name = { H(r, level), gen(c, r) }`, give it a weight in
  `LEVELS[n].arch`. Use `c.keep`/`c.anyKeep` to stay out of vestibules, `c.panel`/`c.lightGrid`
  for fixtures (validated later), `addWater` on the tile level.
- **Level**: add an entry to `LEVELS` (worldgen), `LOOK` and `UV_SCALE`/`paint` (materials,
  textures), ambient/bounce/gain in chunkgen, an ambience branch in `audio.setLevel`, and the
  exit trigger in `main.js` `frame()`. The last level's exit calls `finish()`.
- **Surface**: paint a free layer in `textures.js`, set its scale in `UV_SCALE`.

## Conventions and pitfalls

- Plain ES modules, no bundler, no TypeScript. `worldgen.js` and `chunkgen.js` must stay free of
  three.js and DOM so they run in the worker and in Node.
- Lighting is baked per block from fixtures within 13 m; there are no runtime lights. Brightness
  is tuned by `GAIN`/`AMBIENT`/`BOUNCE` in chunkgen and `exposure` in `LOOK`. Level 0 is meant to
  be dingy, not bright.
- Keys use `event.code` (physical position), so WASD and ZQSD both work unchanged.
- Coordinates: world metres = cells × 0.5; y is up; yaw 0 looks toward −z.
- Changing how hashes are consumed changes every world; that is fine, but re-run the tests.
