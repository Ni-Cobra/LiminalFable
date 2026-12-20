# Agent guide — Liminal Fable

A short first-person liminal-space game in three.js. Four endless procedural levels (carpet
offices, tiled baths, a shopping mall, a housing estate); each hides a rare exit, about 170 m from
where you start, and something with twelve legs hunts you on the way. No assets:
geometry, textures, lighting and audio are all generated at runtime.
No build step, no dependencies beyond the vendored `vendor/three.module.min.js` (r170).

## Design philosophy

Read this before changing anything; most "obvious improvements" violate one of these.

1. **The game speaks for itself.** The only text is the controls screen, "not now" (a pause
   refused during a chase), the end-of-footage card and the final "thank you for playing", and
   on the picture itself only what a tape played back would carry: the camcorder's date and time
   burned into the footage, and the deck's PLAY / PAUSE (`osd.js`). No title, HUD, markers, objectives, prompts, tutorials or pickups.
   The player is guided by light and sound alone (the pit sits in a dead-lit room and drones;
   a pool in a dead hall is white at the bottom and a chord rises out of it; at the end of a hallway the escalator is the one thing still
   running, down into black; the house is the one with every light on, and the tune is coming from it).
2. **Nothing video-gamey.** Exits are places, not objects: a hole in the carpet, a pool with
   light at the bottom. No glowing collectibles, no jump, no inventory, no health. Swimming is not a mode
   either, and nothing holds you up: in water too deep to stand in you go under and sink, and
   holding Space (the one control besides moving, looking and running) swims you up and keeps
   your head out; stay under 20 s and you drown. There is no meter for it, only the picture going
   dark in pulses after 10 s and your own body in your ears. Transitions are physical
   (you fall; you climb) and fade through black or white. There is exactly one creature (see
   [docs/creature.md](docs/creature.md)); it is never explained, never shown on a HUD, and being caught simply ends the
   footage. The camera is held by someone: mouse and keys are wishes passed to a simulated body,
   never the camera itself, and what you see is a camcorder's tape, never a clean render (see
   [docs/camcorder.md](docs/camcorder.md)).
3. **Never author a level by hand.** Everything derives from `(seed, coordinates)` through hashes.
   New content means a new archetype or a new rule, never a placed room.
4. **Not boring, not repetitive.** Variety comes from zone archetypes, height (stairs, terraces,
   basins, tall halls), per-zone palettes and lighting moods (some zones are failing or dark),
   and portals of very different widths. A new idea should add a *kind* of space, not a prop.
   Each level must also *generate* differently, not just look different: the baths are carved
   out of solid as corridors, rings and long halls, with no doors and most of the water over
   your head; the mall lays out its own hallways (which never meet) and packs everything else
   with shops; the estate has no zone walls at all: courtyards of 4×4 blocks, and on the lines
   between them ranges of two-storey flats thirty metres deep with no way straight through: each
   face is a warren of flats and big common rooms, and you cross by a door deep inside it (the way
   to it lit), or up the stairs and over, and sometimes only one way, out over a balcony whose
   parapet has gone.
   A new level should bend the generator's rules, not re-skin the old ones.
5. **Mundane materials, wrong proportions.** Liminal means familiar finishes (carpet, wallpaper,
   ceiling tiles, pool tile) in spaces that are too big, too empty, too regular or pointless
   (stairs to the ceiling, doors that do not open, a room inside a dark hall, a street under a
   painted sky).
6. **Always completable, never a trap.** Every zone must connect all its portals on foot, and
   anything you can drop into must be walkable back out of (the exit pit excepted). This is
   enforced by test, not by hope — see [docs/walkability.md](docs/walkability.md).
7. **Atmosphere is half the game.** Sound is synthesised and reactive (hum follows nearby
   lights, reverb follows ceiling height, footsteps follow the surface), and it is what a cheap
   camcorder put on a worn tape: mono, so a sound is found by turning the camera to it (the mic
   hears best where the lens points; see [docs/camcorder.md](docs/camcorder.md)). Keep it quiet, sparse
   and slightly uneasy. No music beyond the faint far-away tune on level 0, the mall's slow muzak
   coming down from its ceiling speakers (clear only out in the hallways, through the walls in the
   shops, gone during a chase), and the level 0 tune heard clearly, coming from the exit house,
   on the last level. The creature's voice is the one loud thing in the game, and only during a
   chase.
8. **Frightening, but fair.** The creature can be in any room ahead of you (the next room, round
   the next corner: you look in, widen your view, and it is there), but it never turns up behind
   you, never comes into view by itself, never comes closer before it is seen, is never first
   seen up close, does nothing until you have looked at it
   (any of it: one leg is enough), is (after one short lunge) always slower than you, and when it
   gives up it is gone while nothing of it is on screen. One deliberate exception: if you go
   under water while it hunts you, it cannot follow you in, so it camps over you, and while it
   camps it does not give up at all (you come up into it, or you drown: a trap, by design; see
   [docs/creature.md](docs/creature.md)). Fairness is enforced by test (`test/monster.test.mjs`), like walkability.

## The docs

This file is the overview. The technical detail lives in `docs/`:

| Doc | Read it before you touch |
| --- | --- |
| [docs/tools.md](docs/tools.md) | Running and testing anything: every test command and its options, the debug tools (`--debug`), URL params, `window.__game`, headless visual checks, Sculta. |
| [docs/code-map.md](docs/code-map.md) | Any file: one row per file in `src/` and `test/`, saying what it owns. |
| [docs/world-model.md](docs/world-model.md) | The generator: cells and their F/C intervals, storeys, blocks, zones, portals, keep, exits, open and planned levels, per-cell data, lighting and distance. |
| [docs/levels.md](docs/levels.md) | A level: what each of the four is, which generator rules it bends, its exit, and the hooks in `LEVELS`. |
| [docs/walkability.md](docs/walkability.md) | Anything a player can walk on or swim in: the footprint model, the swimming rule, and the things learned the hard way. |
| [docs/creature.md](docs/creature.md) | The creature (`monster.js`, `voice.js`, `TUNE`): arrival, lurking, sight, chase, camping, the catch, darkness, legs, drowning. |
| [docs/camcorder.md](docs/camcorder.md) | The operator and the picture (`aim`, `legs`, `handheld`, `post`, `tape`, `osd`): the rules first, then the numbers and where to tune them. |
| [docs/extending.md](docs/extending.md) | Adding an archetype, a level or a surface: the checklists. |

**Keep the docs true.** When a change makes a doc wrong or incomplete (a new file, a renamed
function, a new rule, a changed number), update that doc in the same change. When you add a doc,
add a row here. Keep this file short: it says what the parts are and where to read more; details
go in `docs/`.

## Run and test

```
node serve.mjs            # http://localhost:5173 (ES modules + worker need http, not file://)
node serve.mjs --debug    # ... with the debug tools (M x-ray, C noclip, ←/→ level)
npm test                  # generator, meshes, operator / tape / footsteps, routes, encounter fairness
npm run dist              # copies the game into dist/
```

`npm test` must stay green. After touching `worldgen.js` or an `arch-*.js` file, also run a larger
radius and dump a few zones to look at them; after changing `TUNE`, run the encounter test. The
commands are in [docs/tools.md](docs/tools.md).

Two warnings that matter more than anything in the docs:

- **Never let headless Chromium take pointer lock.** It leaks around 100 MB a second once it has
  the mouse and has taken a WSL machine down. `?debug=1` never requests it; keep it that way, and
  run a memory watchdog around long headless sessions.
- Audio cannot be verified headlessly beyond "no errors"; say so rather than claiming it sounds
  right.

## How it fits together

- **Generator** (pure, no three.js or DOM; runs in a worker and in Node): `rng.js` hashes,
  `genlib.js` shared pieces and the swimming rule, `worldgen.js` levels, zones, portals, exits and
  the start, `arch-baths.js` / `arch-mall.js` / `arch-estate.js` each level's own archetypes and
  plan, `setpieces.js` / `models.js` / `details.js` props and their assemblies, `chunkgen.js`
  light baking and meshing, `worker.js` the shell around them.
- **World on the main thread**: `chunks.js` streams blocks and answers collision queries,
  `instances.js` draws the props, `nav.js` finds routes on foot and through the air.
- **The operator**: `player.js` the walker and swimmer, `legs.js` the biped, `aim.js` the gaze,
  `handheld.js` the body holding the camera, `kinematics.js` their joints.
- **The creature**: `monster.js` (all its numbers in `TUNE`), `voice.js`.
- **The picture**: `materials.js` shaders and per-level look, `textures.js` the painted layers,
  `reflection.js`, `post.js` and `tape.js` the camcorder and the tape, `osd.js` the words on it.
- **Sound**: `audio.js` ambience, music, microphone and body; `footsteps.js` one buffer per step;
  `recording.js` the camcorder's auto level, the tape and the deck it all plays back through.
- **Glue**: `main.js` boot, input, pause, levels, exits, fades, chase and breath effects, death;
  `devtools.js` debug tools only.
- **Tests** (`test/`): walkability per zone, meshes, the operator and the tape, routes, simulated
  encounters. See [docs/code-map.md](docs/code-map.md) for what each checks.

The one idea to understand: the world is an infinite field of 0.5 m cells, each with a floor and
a ceiling (and on two-storey levels a second interval above), everything derived from
`(seed, coordinates)`. Cells make blocks (24 m), blocks make zones, a zone gets an archetype, and
zone edges get portals; all of it a pure function, so neighbours agree without generating each
other. Details in [docs/world-model.md](docs/world-model.md).

The levels: 0 carpet offices (exit: a pit), 1 tiled baths (a pool with light at the bottom),
2 a shopping mall (an escalator down into black), 3 a housing estate at night (the house with
every light on; the last level). See [docs/levels.md](docs/levels.md).

## Conventions and pitfalls

- Plain ES modules, no bundler, no TypeScript. `worldgen.js` and `chunkgen.js` must stay free of
  three.js and DOM so they run in the worker and in Node.
- Keys use `event.code` (physical position), so WASD and ZQSD both work unchanged.
- Coordinates: world metres = cells × 0.5; y is up; yaw 0 looks toward −z.
- Changing how hashes are consumed changes every world; that is fine, but re-run the tests.
- Lighting is baked; there are no runtime lights. Level 0 is meant to be dingy, not bright.
- Nothing may write the camera or the player's velocity directly in play, and anything that
  integrates goes in `Player.advance` (see [docs/camcorder.md](docs/camcorder.md)).
- Git: when asked to make a change, commit it when done, on `master`. Never create branches.
  Further adjustments to that change in the same session go into it with `git commit --amend`,
  not as new commits.
