# Agent guide — Liminal Fable

A short first-person liminal-space game in three.js. Six endless procedural levels (carpet
offices, tiled baths, a shopping mall, a sports centre, an indoor playground, an airport); each hides a rare exit, about 140 m from
where you start (in the offices about 110 m, and they grow commoner the further you go), and something with twelve legs hunts you on the way. No assets:
geometry, textures, lighting and audio are all generated at runtime.
No build step, no dependencies beyond the vendored `vendor/three.module.min.js` (r170).

## Design philosophy

Read this before changing anything; most "obvious improvements" violate one of these.

1. **The game speaks for itself.** The only text is the end-of-footage card and the final "thank
   you for playing", both written by the deck on its own picture where a tape ends (`ending.js`: with the date, the
   deck's count, STOP and the marks of winding back; the card's "next footage"), and on the picture itself only what a tape played back would carry: the
   camcorder's date and time burned into the footage, and the deck's own (`osd.js`): PLAY / PAUSE,
   ERROR (a pause refused during a chase: the button clicks and nothing stops), its page of
   controls before the tape plays and while it is paused, and on a touch screen the four arrows
   you walk with and a fast-forward mark that takes you to the next level (FF; none on the last). No title, HUD, markers, objectives, prompts, tutorials or pickups.
   The player is guided by light and sound alone (the pit sits in a dead-lit room and throbs;
   a pool in a dead hall is white at the bottom and a chord rises out of it; at the end of a hallway the escalator is the one thing still
   running, down into black; in a dead hall of the playground a slide is lit from inside and goes down through the floor, a musical box playing
   in it; in a dim corner of an airport one gate is open, with a rush of air in it; in the middle of a dark stadium stands a house with every light on, the tune is coming from it, and somebody's coloured balls have rolled down its hallway).
2. **Nothing video-gamey.** Exits are places, not objects: a hole in the carpet, a pool with
   light at the bottom. No glowing collectibles, inventory or health. On foot Space loads a small
   jump, gets the body up onto anything in front of it as high as the chest (a big step, a knee, or both hands with the camcorder set down on it: `getup.js`), and in front of a wall with climbing holds it takes hold of it, for exactly as long as it is held (let go of
   it and you drop): a body with two hands and two
   feet on holds that are really there, no stamina bar, no falling by bad luck (`climb.js`). A steel ladder (the baths) is climbed the same way, straight out of the water too. In deep water a fall carries you under and you sink. Hold Space to swim up and stay at
   the surface. To climb out, the operator sets the camcorder down on the edge and picks it up
   again. You can keep holding Space as you walk away. There is no time limit underwater.
   Balls hold you too, waist deep; a fall takes you under them, where they lock, and you heave yourself up again with Space or by walking
   (`pit.js`). A slide takes you when you walk into it and lets go of you at its end (`slide.js`). A belt takes you along as you stand,
   and where it goes through a wall you lie down on it (`ride.js`).
   The body has weight, so the operator finds doors by themselves: headed for the wall right beside
   an opening, the feet take them through it (`doorway.js`; the view is never touched). The
   camcorder has a light on it that comes on by itself in the dark (`lamp.js`): no key, no battery.
   On a touch screen (`touch.js`) the same body runs by default, jumps gaps by itself,
   climbs a wall you walk into and hangs on while your finger is on the arrows, and swims up while you move.
   **No room is an activity or a minigame.** What moves the player (balls, slides, belts, ladders, falls) is never there to be played with, and gives
   no power that a tired person with a camcorder would not have: it is there because the building is like that. (Trampolines that threw you
   and ice you slid on were built once, and taken out again for this. A bowling alley may stay, as long as nobody can bowl.)
   Falls and climbs between levels fade through black or white on the tape, but for the slide out of the playground, which simply goes on into the airport. There is never more than one creature to be seen (see
   [docs/creature.md](docs/creature.md)); it is never explained, never shown on a HUD, and being caught simply ends the
   footage (the next tape starts on the level it stopped on). The operator is never shown: no hands, feet, shadow or reflection, and no mirrors. A body that is a little wrong
   breaks what a body that is only heard and felt holds up. The camera is held by someone: mouse and keys are wishes passed to a simulated body,
   never the camera itself, and what you see is a camcorder's tape, never a clean render (see
   [docs/camcorder.md](docs/camcorder.md)).
3. **Never author a level by hand.** Everything derives from `(seed, coordinates)` through hashes.
   New content means a new archetype or a new rule, never a placed room.
4. **Not boring, not repetitive.** Variety comes from zone archetypes, height (stairs, terraces,
   basins, tall halls), per-zone palettes and lighting moods (some zones are failing or dark),
   and portals of very different widths. A new idea should add a *kind* of space, not a prop.
   Each level must also *generate* differently, not just look different: the offices stand on
   sections whose floors do not line up; the baths are carved
   out of solid as corridors, rings and long halls, with no doors and most of the water over
   your head, in flat sections at different heights joined by stairs, ladders and falls into water; the mall lays out its own hallways (which never meet) and packs everything else
   with shops, with an atrium, a cinema or a loading bay somewhere behind them; in the playground down is easy and up is work: padded cells up to four floors high, and floors that just end over
   deep balls, and slides, none of which lead back, with gardens under a ceiling and a school round a pit of balls in between; the airport is corridors and lounges under a roof that is only drawn, in pieces that never touch:
   between every two of them lies a piece of a dead metro, and the way on is down, through and up again; baggage belts go one way through the walls, into what is behind them; the sports centre is built upwards: its rooms are floors set 48 m apart into an endless
   climbing gym, halls of raking walls over and under and beside each other, and the only way from floor to floor is to climb.
   A new level should bend the generator's rules, not re-skin the old ones.
5. **Mundane materials, wrong proportions.** Liminal means familiar finishes (carpet, wallpaper,
   ceiling tiles, pool tile) in spaces that are too big, too empty, too regular or pointless
   (stairs to the ceiling, doors that do not open, a room inside a dark hall, a street under a
   painted sky, a table laid for forty children at the height of your knee).
6. **Always completable, never a trap.** Every zone must connect all its portals on foot, and
   anything you can drop into must be walkable back out of (the exit pit excepted). This is
   enforced by test, not by hope — see [docs/walkability.md](docs/walkability.md).
7. **Atmosphere is half the game.** Sound is synthesised and reactive (hum follows nearby
   lights, reverb follows ceiling height, footsteps follow the surface), and it is what a cheap
   camcorder put on a worn tape: in stereo, so a sound is found by ear: what is to the left is on the left, and stays where it is as you
   turn (see [docs/camcorder.md](docs/camcorder.md)). Keep it quiet, sparse
   and slightly uneasy. Every few minutes something in the building does something by itself, a row of lights, a telephone, a shower (`happenings.js`): from a real place, never explained,
   never a jump scare, never a hint about the way out, and never while the creature is about (see [docs/levels.md](docs/levels.md)). No music beyond the faint far-away tune on level 0, the mall's slow muzak
   coming down from its ceiling speakers (clear only out in the hallways, through the walls in the
   shops, gone during a chase), the level 0 tune heard clearly, coming from the lit house
   in the middle of a dark stadium, once more out of the door behind you on the other side of it, and then never again, and the musical box down in the playground's last slide. The creature's voice is the one loud thing in the game, and only during a
   chase, but for the last quarter of a minute of it all, when an aircraft comes apart round you and then there is no sound (when it has been seen the building goes quiet, and there is something small and wet).
8. **Frightening, but fair.** The creature may be in several places, all round you, 20 to 50 m off, wherever there is light to see it by; but these
   are only places, and the first you look at is the one it was in: there is one on the picture and never a sign of another. (The next room, round
   the next corner, across the pool, in the far corner of the room you are heading for: never where you have looked in the last while.) It never comes from behind
   you, never comes into view by itself, never moves before it is seen, is never first
   seen from nearer than 20 m, and does nothing until you have looked at it
   (any of it: one leg is enough). Then white lights come on where a face would be, round ones that wander, never eyes, and it goes to the middle of your picture (the middle half of it will do), coming no nearer than 23 m (or than it was), for two seconds at most and
   less the straighter you look at it, and then it comes: it moves, never the camera. It is (after one short lunge) always slower than you, and when it
   gives up it is gone while nothing of it is on screen. Lamps fail round you while it hunts, or the whole building goes dark for some seconds, but the light on the camcorder never does. One deliberate exception: if you go
   under water while it hunts you, it cannot follow you in, so it camps over you, and while it
   camps it does not give up. Surfacing within reach means getting caught (see
   [docs/creature.md](docs/creature.md)). Someone climbing is slower than it, so near a climbing wall it slows down too, and so it does near
   someone wading in balls. Under balls, lying still, you are hidden from it; on a slide it cannot take hold of you. Fairness is enforced by test (`test/monster.test.mjs`), like walkability.

## The docs

This file is the overview. The technical detail lives in `docs/`:

| Doc | Read it before you touch |
| --- | --- |
| [docs/tools.md](docs/tools.md) | Running and testing anything: every test command and its options, the debug tools (`--debug`), URL params, `window.__game`, headless visual checks, the audit of the props. |
| [docs/code-map.md](docs/code-map.md) | Any file: one row per file in `src/` and `test/`, saying what it owns. |
| [docs/world-model.md](docs/world-model.md) | The generator, and what is drawn of it: cells and their F/C intervals, storeys, blocks, zones, portals, keep, exits, open and planned levels, per-cell data, water, lighting and distance, wear and trim. |
| [docs/levels.md](docs/levels.md) | A level: what each of them is, which generator rules it bends, its exit, and the hooks in `LEVELS`. |
| [docs/walkability.md](docs/walkability.md) | Anything a player can walk on, jump across, climb or swim in. Covers the footprint model, steps, climbing walls, jumping, swimming and climbing out. |
| [docs/creature.md](docs/creature.md) | The creature (`monster.js`, `voice.js`, `TUNE`): arrival, lurking, sight, chase, camping, the catch, darkness, legs. |
| [docs/camcorder.md](docs/camcorder.md) | The operator and the picture (`aim`, `legs`, `handheld`, `post`, `tape`, `osd`): the rules first, then the numbers and where to tune them. |
| [docs/models.md](docs/models.md) | Any prop: what it must have to pass for real, the kit they are modelled with, how to work, how they are drawn. |
| [docs/props.md](docs/props.md) | The list of all props by level, with a verdict on each: what is still to be rebuilt. |
| [docs/extending.md](docs/extending.md) | Adding an archetype, a level or a surface: the checklists. |

**Keep the docs true.** When a change makes a doc wrong or incomplete (a new file, a renamed
function, a new rule, a changed number), update that doc in the same change. When you add a doc,
add a row here. Keep this file short: it says what the parts are and where to read more; details
go in `docs/`.

## Run and test

```
node serve.mjs            # http://localhost:5173 (ES modules + worker need http, not file://)
node serve.mjs --debug    # ... with the debug tools (M x-ray, C noclip, V clean view, ←/→ level)
npm test                  # generator, meshes, operator / tape / footsteps, jumps / water, climbing, doors / lamp, routes, encounter fairness
npm run test:quick        # the same on small samples, for everyday use
node test/play.mjs        # plays the whole game through without a screen, main.js and all (docs/tools.md)
npm run dist              # copies the game into dist/
```

`npm run test:quick` is the everyday check: run it once, when a change is done. `npm test` is the
thorough one and must stay green too, but it is slow: keep it for changes that reach everywhere.
After touching `worldgen.js` or an `arch-*.js` file, dump a few zones to look at them; after changing
`TUNE`, run the encounter test. The commands are in [docs/tools.md](docs/tools.md).

Two warnings that matter more than anything in the docs:

- **Never let headless Chromium take pointer lock.** It leaks around 100 MB a second once it has
  the mouse and has taken a WSL machine down. `?debug=1` never requests it; keep it that way, and
  run a memory watchdog around long headless sessions.
- Audio cannot be verified headlessly beyond "no errors"; say so rather than claiming it sounds
  right.

## How it fits together

- **Generator** (pure, no three.js or DOM; runs in a worker and in Node): `rng.js` hashes,
  `genlib.js` shared pieces and the swimming rule, `worldgen.js` what each level is and their order, zones, portals and
  the start, `exits.js` the ways out, `arch-carpet.js` / `arch-baths.js` / `arch-mall.js` (`mall-rooms.js`: its big rooms, `escalator.js`: the way out, as far down as it goes) / `arch-play.js` (`arch-frame.js`: its soft-play frames, `softplay.js` the tubes, pads and girders they are built of, `arch-garden.js`, `arch-school.js`: its gardens and its school; `growth.js` trees and what else is painted by the vertex) / `arch-terminal.js` (`airport-plan.js`, `terminal-plan.js`, `terminal-rooms.js`, `airport-loops.js`: the doors that leave no dead end in it, `arch-airside.js`: its hidden side) and `arch-metro.js` (`metro-plan.js`, `metro-station.js`) and `arch-aircraft.js` / `arch-sports.js` each level's own archetypes and
  plan (`belts.js` / `beltmesh.js` the airport's belts, `airport-kit.js` what it is built with, `airport-roof.js` its roof, `part.js` a room that lies any way round, `sections.js` the heights of the baths and what joins them, `arch-estate.js`: a sixth level, kept but not played), `stairs.js` the sections level 0 stands on and the staircases between them, `slidemesh.js` the slides, `arrival.js` the one from the playground into the airport, `threshold.js` the finish inside doorways, `relief.js` ground that bends (dunes, lawns), `rock.js` / `gympieces.js` / `rockmesh.js` / `air.js` the climbing gym (halls without end and what is built into them, not cells), `stadium-roof.js` the roofs of the stadiums, `holds.js` the holds on the climbing walls, `setpieces.js` / `models.js` / `props.js` / `details.js` props and their assemblies, `crafted.js` the ones that are modelled (`craft-*.js`; `kit.js` with what, `finishes.js` out of what, `occlusion.js` how dark it is in them), `sparse.js` fewer of those, `traces.js` (`models-traces.js`) what has been taken out of the plainest rooms or left in them, `bake.js` the light, `chunkgen.js`
  the mesh, `worker.js` the shell around them.
- **World on the main thread**: `chunks.js` streams blocks and answers collision queries,
  `seen.js` what of it is not behind a wall, `ahead.js` has the next level ready before you get there, `paints.js` puts its surfaces on the GPU, `instances.js` and `crafted-view.js` (`crafted-library.js`, `crafted-material.js`) draw the props, `nav.js` finds routes on foot and through the air,
  `pipes.js` makes the slides solid to the creature.
- **The operator**: `player.js` the walker and swimmer, `glide.js` what they carry over steps, `getup.js` up onto things, `jump.js` the takeoff, `solid.js` the exact faces round them, `climb.js` the climber, `legs.js` the biped, `aim.js` the gaze,
  `opening.js` how a tape begins,
  `pit.js` the body in balls, `slide.js` the body on a slide, `ride.js` on a belt,
  `doorway.js` the feet finding a door, `handheld.js` the body holding the camera, `lamp.js` the
  light on it, `kinematics.js` their joints.
- **The airport's own**: `cargo.js` what lies on the belts, `pa.js` the announcer, and the end of the game: `boarding.js` the way out, `fuselage.js` the aircraft and the order it
  comes apart in, `wreck.js` how that is drawn, `wreck-making.js` what every piece of it sounds like, `wreck-sound.js` how that is played.
- **Balls**: `heap.js` where every one lies and the ones that move, `balls.js` how they are drawn, `ballpit.js` the pit you
  are in, `toys.js` the loose ones and the balloons; `skittles.js` the pins and balls of the bowling alleys.
- **What gives when walked into**: `loose.js` (which props do, and how: `GIVES` in `props.js`).
- **The creature**: `monster.js` (all its numbers in `TUNE`), `voice.js`.
- **What happens by itself**, now and then: `happenings.js`; `places.js` what in the world could make a sound. What the lamps do in a chase: `failing.js`.
- **The picture**: `materials.js` shaders and per-level look, `haze.js` the one haze everything drawn is seen through, `textures.js` the painted layers,
  `water.js` waves and spray, `falls.js` water going over an edge, `lens-water.js` drops and condensation, `reflection.js`,
  `post.js` and `tape.js` the camcorder and the tape, `osd.js` the words on it, `ending.js` and `deck-picture.js` what the deck shows where a tape ends.
- **Sound**: `ambience.js` what each level sounds like, music; `audio.js` microphone and body; `footsteps.js` one buffer per step;
  `rush.js` the air going by somebody who falls; `soaked.js` somebody coming out of water; `roomtone.js` the rooms and happenings that are heard from somewhere; `recording.js` the camcorder's auto level, the tape and the deck it all plays back through.
- **Time**: `clock.js` the footage's clock, which stands still while the tape is paused, and the room's, which does not; `deck.js` the deck's own sound.
- **Glue**: `main.js` boot, input, pause, levels, exits, fades, chase effects, death; `touch.js`
  touch screens (the deck's arrows and fast-forward, drags and taps, turned into the same wishes);
  `devtools.js` debug tools and `stats.js` the figures of `?stats=1`, neither part of the game; `cores.js` how many workers a phone can spare, `pace.js` how many pictures a second and how fine.
- **Tests** (`test/`): walkability per zone, meshes, the operator and the tape, climbing, doors and the lamp, routes, simulated
  encounters. See [docs/code-map.md](docs/code-map.md) for what each checks.

The one idea to understand: the world is an infinite field of 0.5 m cells, each with a floor and
a ceiling (and on levels with storeys more such spaces above; the sports centre also has whole floors of zones over one another, and a gym between them that is not cells at all), everything derived from
`(seed, coordinates)`. Cells make blocks (24 m), blocks make zones, a zone gets an archetype, and
zone edges get portals; all of it a pure function, so neighbours agree without generating each
other. Details in [docs/world-model.md](docs/world-model.md).

The levels, by number (the order they are played in is `ORDER` in worldgen.js: 0, 1, 2, 3, 5, 6): 0 carpet offices, on flat sections at different heights joined by staircases (exit: a pit), 1 tiled baths (a pool with light at the bottom),
2 a shopping mall (an escalator down into black), 3 a sports centre (a house with every light on in
the middle of a dark stadium: in at its door, and out of a playhouse in the playground). 4, a housing estate at night, is kept but not played (`?level=4`). 5 a playground, played after the sports centre (a slide lit from inside that goes down through the floor), and 6 an airport at night, the last
level (a jet bridge to the side door of an airliner, which then leaves, comes apart, and leaves nothing but white). See [docs/levels.md](docs/levels.md).

## Conventions and pitfalls

- Plain ES modules, no bundler, no TypeScript. `worldgen.js` and `chunkgen.js` must stay free of
  three.js and DOM so they run in the worker and in Node.
- Keys use `event.code` (physical position), so WASD and ZQSD both work unchanged.
- What differs between levels is a property in one of their four tables (`LEVELS` in worldgen.js, `SURFACES` in textures.js, `LOOK` in materials.js, `SOUND` in
  ambience.js), and code asks for the property, never for the level's number.
- Coordinates: world metres = cells × 0.5; y is up; yaw 0 looks toward −z.
- Changing how hashes are consumed changes every world; that is fine, but re-run the tests.
- Lighting is baked; the only runtime light is the camcorder's own lamp (`uLamp`). Level 0 is meant to be dingy, not bright.
- Nothing may write the camera or the player's velocity directly in play, and anything that
  integrates goes in `Player.advance` (see [docs/camcorder.md](docs/camcorder.md)).
- Time comes from `clock.js` and nowhere else. Whatever is on the tape goes by the `dt` it is given and by `footage.later`, or by its AudioContext's `currentTime`; `wall()`
  is the deck's and the machine's. A pause stops the first and nothing of the second (see [docs/camcorder.md](docs/camcorder.md), A pause).
- Git: when asked to make a change, commit it when done, on `master`. Never create branches.
  Further adjustments to that change in the same session go into it with `git commit --amend`,
  not as new commits.
