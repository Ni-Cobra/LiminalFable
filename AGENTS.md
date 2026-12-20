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
   "The thing"); it is never explained, never shown on a HUD, and being caught simply ends the
   footage. The camera is held by someone: mouse and keys are wishes passed to a simulated body,
   never the camera itself, and what you see is a camcorder's tape, never a clean render (see
   "The operator and the tape").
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
   enforced by test, not by hope — see "Rules that keep it safe".
7. **Atmosphere is half the game.** Sound is synthesised and reactive (hum follows nearby
   lights, reverb follows ceiling height, footsteps follow the surface). Keep it quiet, sparse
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
   "The thing"). Fairness is enforced by test (`test/monster.test.mjs`), like walkability.

## Run, test, look

```
node serve.mjs            # http://localhost:5173 (ES modules + worker need http, not file://)
node serve.mjs --debug    # ... with the debug tools in the page (M x-ray, C noclip, ←/→ level)
npm test                  # generator, meshes, operator / tape / footsteps, route finder, encounter fairness (must stay green)
npm run dist              # copies the game into dist/
node test/gen.test.mjs 14 2,3                           # larger radius, only levels 2 and 3
node test/gen.test.mjs dump <level> <bi> <bj> [seed]    # ASCII map of the zone at a block
                                                        # (two-storey levels also print the upper floor;
                                                        # ~ wading water, % water to swim in, @ over 10 m deep; NOW=1 shows
                                                        # floor depths instead, TRAPS=1 marks trap footprints)
node test/gen.test.mjs find <level> <archetype> [seed]  # blocks where an archetype occurs
node test/nav.test.mjs [radius]                         # nav.js finds a route between every pair of portals
node test/footage.test.mjs                              # the operator's body, steering, the tape chain, the clock, footsteps
node --import ./test/lib/three-loader.mjs test/monster.test.mjs [n] [levels]   # simulated encounters
VERBOSE=1 node --import ./test/lib/three-loader.mjs test/monster.test.mjs 4 0  # ... one line per encounter
```

Debug tools (`src/devtools.js`, only when the server runs with `--debug`, which sets
`window.__DEVTOOLS` in the page): **M** draws the creature (body and every leg bone) and the exits
through walls, with a status line in the corner; **C** toggles noclip (move keys along the view,
Space up, X down, Shift fast; no fog, the creature waits); **←/→** load the previous / next level.
M and C go by the letter typed, so they work on AZERTY too. They are not part of the game: keep
them out of it (and `--debug` is not the same thing as `?debug=1`, which is for automation).

In the game itself, while paused (not during a refused "not now"), pressing the same arrow three
times running (←←← or →→→) loads the previous / next level (`skipKey` in main.js). It is not
shown anywhere.

URL params: `?seed=N` fixes the world (and every "next footage" after a death; without it each
tape is a new world), `?level=0..3` picks the level, `?monster=0` keeps the creature away,
`?debug=1` plays without pointer lock and is meant for automation. `window.__game` exposes
`state, player, handheld, chunks, audio, keys, logic, monster, voice, TUNE, camera, renderer, scene, post,
canvas, osd, nearestExit(), tp(x, z, yaw, pitch), loadLevel(n), finish(), summon(dist, behind),
pause(), restart()`. `summon` puts the creature in front of (or behind) the player; it still has
to be looked at before it chases.

Headless visual checks work with Playwright's Chromium and software GL
(`--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`). It is very slow (a few
fps), so allow long waits. To look at a far place: set `player.x/z`, wait for chunks to load,
then call `tp()` (it returns false while chunks are missing). Do not leave the player inside
solid matter between those steps for long — collision will slide it away.

**Never let headless Chromium take pointer lock.** It leaks around 100 MB a second once it has the
mouse (even on a blank page) and has taken a WSL machine down. `?debug=1` never requests it;
keep it that way, and run a memory watchdog around long headless sessions.

Audio cannot be verified headlessly beyond "no errors"; say so rather than claiming it sounds right.

To look at a single model (a piece of furniture in `src/models.js`) or to sketch a new one, use
Sculta rather than the browser: `.agents/skills/sculta/preview desk 2 1 0.8 out.png` renders it from
four sides in milliseconds on the CPU. Read `.agents/skills/sculta/SKILL.md` first. Sculta is a design
aid only: the game still ships no mesh files.

## Map of the code

| File | Role |
| --- | --- |
| `src/rng.js` | Integer hash, seeded RNG, value noise. Everything deterministic comes from here. |
| `src/genlib.js` | Shared generator pieces: constants, the swimming rule (`SWIM`, `CLIMB`, `SWIM_SPEED`, `support`, `wade`), `Ctx` (the per-zone drawing context), distance field, `walkable`, `fillTraps` (swim-aware). |
| `src/worldgen.js` | Pure generator: `LEVELS` config, zones, portals, shared archetypes, exits and exit progress, start. No three.js. |
| `src/arch-baths.js` | Level 1 archetypes: corridors, lanes, rings (whose core may be a sump), cubicles, cascade, well (carved out of solid on a `Plan`, then `ensure` / `build` / `seal`), the rarer big rooms (baths, canals, meander, cistern), and the level's start (`startpool`) and exit (`descent`, 20 m deep, with `EXIT_DEPTH` / `EXIT_HALF`, which `World.exitInfo` reads; its pure white comes from the shaders, materials.js `uGlow`). `deepN` sets how deep ordinary deep water is. |
| `src/arch-mall.js` | Level 2: the hallway plan (`hallPlan` / `hallAt`, one per exit region), the level's hooks (`mallForced`, `mallPortal`, `mallExit`, `mallStartable`, `mallPost`), shop zones (`units`, `stores`: an irregular grid of shops; `furnish` fits out a shop of each kind), hallway blocks (`hallway`), the way out (`escalator`), the start (`hallStart`). |
| `src/arch-estate.js` | Level 3: the plan (courtyards of 4×4 blocks, range lines on block edges at 1 mod 4: `rangeBlock`, `groupSides`), the ranges of flats on the lines (`rangePlan` per stretch of line: four crossings and eight units, each unit a warren laid out by `layout` / `bsp`, with a `stairwell`, doorways by `linkRooms`, a `facade` and `fitOut`; `courtStyle` per courtyard; all pure and cached, a few dozen at a time), furniture for flats and houses (`furnish`, `ITEM`, `FURNISH`), the level's hooks (`estateForced`, `estatePortal`, `estateBand`, `estateExit`, `estateStartable`), archetypes (streets of houses, close, green, car park, hall, the lit house `home`, the house you wake in `wake`, the range's own blocks `range`), and the `streets` post-pass that draws road markings, street lights, each zone's halves of the ranges and the car parks in front of them. |
| `src/chunkgen.js` | Per-block light baking (per storey) and meshing into typed arrays. Pure. |
| `src/worker.js` | Thin worker shell around the two files above. |
| `src/chunks.js` | Main-thread streaming of blocks (radius 5), mesh creation, cell lookup for collision. Falls back to main-thread generation if the worker fails. |
| `src/player.js` | Circle-vs-cells walker, advanced in substeps of at most 1/120 s (`update` → `advance`): slide, step up ≤ 0.32 m, fall, wade, swim (in deep water it sinks unless Space is held, which swims it up and keeps it at the surface; hauls itself out onto an edge it swims into; never rises into a ceiling), the breath clock (`held`, `BREATH`), stroke / breath / splash / climb / dive / bubbles / surface events (footsteps come from `legs.js`); picks the storey it has room in. Keys never set its velocity: `body.legs.drive` pushes it through the stance foot, and a wall takes the normal impulse (`legs.hit`). `body` is the operator (`handheld.js`); `eyeY()` is the lens height. `boost` scales speed and leg force (fear, during a chase). |
| `src/handheld.js` | The operator (`Handheld`, `player.body`, `__game.handheld`): owns the gaze (`aim`) and the legs; spine, neck, two arms and two grips as driven joints, whose unequal travel turns and rolls the case (`rotation`) and places the lens (`lens`, within 5 cm sideways and about 10 cm ahead of the player's centre); breathing, effort, tremor (`shake`: fear; steep pitch), the frame's drift off the gaze (`hold`: settled when standing still), weight shifts standing (`weight` → `legs.lean`), the arms' swing once a stride running, impulses from steps (each its own), stumbles, landings, strokes and climbs, and `flinch` (main.js calls it when the creature is seen). `LENS`: the field of view and 4:3 shape every camera uses. Exposes `turn`, `brake`, `rub`, `effort`, `impact` for the handling sounds; `release` carries the wrists' momentum into the wrench at a catch (or lets the grip go slack when drowned); `view(camera)` poses the camera. |
| `src/aim.js` | Mouse travel → gaze target (`SENSITIVITY`); each axis follows a minimum-jerk quintic (`Reach`) retargeted from its current angle, velocity and acceleration whenever more travel arrives, its duration growing with distance: a 1° correction takes about 0.05 s, a 180° swipe about 0.34 s (0.38 s through the wrists). |
| `src/legs.js` | Reduced biped (74 kg): keys ask for a pace and a way to go, and the stance foot supplies a limited, slowly developing ground force (more for braking and cutting; a change of way while moving is a curve, `curve`, with a sideways grip that grows with the sharpness of the turn, except in fear); the swing foot aims ahead, probes the floor (`place`: its own storey, finish and water depth, carried into its `step` event) and plants on time; a run has a flight phase; a step's force varies (now and then a heavy one) and a running foot sometimes catches (`stumble` on the `step` event); `lean` sets the pelvis over one foot; the pelvis is held down by the planted legs (at once, since bone cannot stretch), sinks ahead of a long step and straightens on a spring (`sag`); knees by `bend`. |
| `src/kinematics.js` | Allocation-free helpers for the operator: `Joint` (one driven, damped degree of freedom), `bend` (two-bone IK with a pole; never stretches bone), `offset`, `wrap`, `clamp`. |
| `src/nav.js` | Time-sliced A* over 2×2 footprints. Walking (default): either storey, the same walk (and swim) model as the generator test, swum steps costing 1/`SWIM_SPEED`, plus straight-line walkability (the test's scripted players use it). Flying (`{ fly: true }`, the creature): bands of air at least `GAP` tall, starting at the water surface where there is water, plus `bandAt` / `fits` / `flyLine`, which judge a body by the cells it really overlaps. |
| `src/monster.js` | The creature: spawning, stalk / chase state machine (`TUNE` holds every number), camping over a diver (`camp`, inside the chase), floating body and the darkness around it, 12 procedural legs up to 7 m (foot placement by ray casts onto floor, wall, ceiling or the water surface, three-bone IK), sight tests for every part of it (`clear` walks every cell a line crosses; hiding is judged from anywhere within `WIDE` of the lens), the catch lunge. |
| `src/voice.js` | The creature's voice: three synthesised throats (one far below) fed random gestures (never a fixed pattern), overdrive, delay-line pitch shifters, a comb and a long reverb of its own; rattle / croak / skitter cues, leg ticks (a plop on water), the dry last scream (`kill`); while it camps, a quieter register (`wait`: moan, murmur, coo, whine, hum, long inhale, wet clicks and taps). |
| `src/materials.js` | World and water shaders, per-level look (`LOOK`; `sky` makes the SKY layer self-lit; `clear` is also the far fog), the fade to it with distance (`FAR`), the darkness the creature carries (`uDark`, `uFeet`), the baths' way out (`uGlow`: the bottom of the nearest exit pools is pure light, through water and fog; `uMilk`: how far down into that white the eye is, the water's fog turning white). |
| `src/textures.js` | Paints the 24-layer array texture per level (only the current level's is kept alive). |
| `src/post.js` | HDR target → bloom → contact shading → the camera (`final`: barrel distortion that breathes with focus, shutter blur reprojected from depth and the previous view, depth of field from the autofocus, CCD smear under very bright lights, sensor noise in linear light before gain (`PICKUP`), auto iris / white balance / focus from `METER`, video transfer with knee and clip, the camcorder's clock written in (`tStamp`), a little of the previous field kept in still areas) → the tape (`RECORD`, at 576 lines whatever the screen; `faults` times the tracking slips and line jumps, and the noise bar while `paused`) → display (the deck's words, `tOsd`). Fear (`uFear`: lens, fringe, the picture going dark in waves); out of breath (`uBreath`: dark pulses closing in from the edges); under water the picture goes green, except lights too bright to look at and the white of the baths' way out (`uMilk`). `cut()` drops motion and meter history: call it after any teleport or level load. |
| `src/tape.js` | GLSL for the camcorder: `METER` (a 2×1 ping-pong: exposure and white balance each with its own lag, and a contrast-detect autofocus: lens focus, motor speed and the mark it settled on; it waits, overshoots, and hunts in poor light), `PICKUP` (photon and read noise, per field, interlaced), `RECORD` (a worn long-play PAL tape: narrow luma and chroma bandwidths, chroma delay, bleed and phase error, peaking rim and echo, line jitter and sway, streaky luma noise and colour blotches, level pumping, slow bands and a hum bar, head switching at the bottom, dropouts, ragged blanking at the edges, tracking slips `uTrack`, line jumps `uJump`). |
| `src/osd.js` | The words on the picture, in a 5×7 pixel font drawn into two canvases (red letters, green edge): the camcorder's date and time (`stamp`, written into the footage by `final`), and the deck's PLAY / PAUSE (`deck`, over the playback by `display`). `night(seed)`: each world is a night between 1994 and 1999; `clock(start, recorded)`: what the camcorder reads. Main thread only. |
| `src/audio.js` | All ambient sound (WebAudio synthesis), footsteps (per shoe, from its own floor and water depth) and swimming, the mall's music (`muzak` / `mnote`), the heartbeat, and the tape cut when you are caught. Everything on `master` goes through the camcorder's microphone (EQ, preamp, slow auto level: `mic`); the operator's handling (`handling`: strap and case rub, sleeve, breath after running, grip knocks on a hard stop) is close and dry, and `quietHands` silences it whenever the simulation stops. Under water the master is low-passed; your own body (dive, bubbles, `strain`, `drown`) goes round that on the `body` bus. |
| `src/footsteps.js` | `footfall` writes one mono buffer per step: heel and forefoot contacts, sole slap, the floor's modes (`floors`: hard, lino, carpet, wood, metal, asphalt, grass), slip friction and grit; returns its reverb send. |
| `src/devtools.js` | Debug tools (`serve.mjs --debug` only): x-ray of the creature and exits, noclip, level skipping. |
| `src/main.js` | Boot, input (mouse travel goes to `handheld.mouse`, never to yaw), pause rules, level switching (you arrive looking the way you were, unless the start says which way: `face`), exit triggers, fades, the white of the baths' way out (`updateWhite`), chase effects (lights, lens, heartbeat, the operator's flinch), breath (pulses, drowning), death and "next footage", the 4:3 frame between black bars (`resize`), the camcorder's clock and the deck's PLAY / PAUSE (`osd`), per-frame glue. The camera is posed from the operator before the creature's sight tests, so it reacts to the view you get. |
| `test/gen.test.mjs` | Walkability analysis of generated zones, both storeys, upstairs portals included (each must have a way down, and a way up to it if it is entered from this side: `up`, `from`); no ceiling over deep water lower than a swimmer's head; on level 1, a real Player sinking into every exit pool nearby must get out before `BREATH[0]`. |
| `test/nav.test.mjs` | nav.js agrees with the generator: routes between all portals (from an upstairs portal that is only a way out, rather than to it), only legal steps. |
| `test/footage.test.mjs` | The operator: turns at 20–144 fps (arrival time, overshoot, a retarget keeps the wrists' momentum), pitch limits, cadence and a run's flight phase, planted feet that never slide, fixed bone lengths, stopping distance, walls, each shoe's own floor at a seam, smooth stairs, hips that never jump, key combinations that bend the path without shoving the body or rolling the picture, quarter turns at a run (and in fear), a lens that stays within `WIDE` / 2 standing still, a pivot led by neck then spine then hips, the catch wrench taking the short way round. The tape chain without a GPU (no pass samples its own target, `cut` drops history). The camcorder's clock (its nights, rolling over midnight). Footstep waveforms (finite, decaying, surfaces distinct). |
| `test/monster.test.mjs` | Simulated encounters with scripted players (ignore / freeze / walk / flee, and on level 1 dive; all but ignore wander, mostly onward, until they see something of it; walkers turn their back the moment it is spotted; all hold Space in deep water, except a diver going under) against the real Player and Monster, seen through the real operator's lens (they turn by mouse travel, with the same delay as you, move with the body's inertia, and flinch when they first see it, as main.js makes you); checks the fairness rules, and that it camps over divers (who drown if they stay down, and are caught if they come up under it; `plunge` makes sure of those cases with a diver already in deep water when the chase starts), and that diving into the level 1 exit pool with it after you still gets you out. |
| `test/lib/` | `three-loader.mjs` (lets Node import `three` from vendor/), `cells.mjs` (Chunks-style cell lookup straight from the generator). |

## The four levels

| # | Place | Generator rules it bends | Exit |
| --- | --- | --- | --- |
| 0 | Carpet, wallpaper, tubes | Lattice of rooms behind doors | A pit in a dead-lit room (`pitroom`), you fall |
| 1 | Tile, water, daylight wells | No doors, narrow openings; carved out of solid, mostly small zones: bending corridors with flooded runs and round rooms (`corridors`), lap pools in long halls (`lanes`), ring corridors round a plunge pool or a sump 12–22 m deep (`rings`), changing cubicles (`cubicles`), pools stepping down weir by weir (`cascade`), square halls round a diving well whose sides step in a ledge or two under the water before the middle drops 12–30 m into the dark (`well`); rarer big rooms (`baths`, `canals`, `meander`, `cistern`). Most water is deep enough to swim (2.2–6 m, most of it over 3 m), and about a quarter of zones can only be crossed by swimming. You arrive by falling into a deep pool (`startpool`, 3.6 m: you go right under and come up holding Space) | A square pool 20 m deep in a dead hall, white tile, its floor all light: the light wells up out of it and lights the hall round it, and the chord rises from it (`descent`). Looking down it is a shaft into pure white (the shaders paint the bottom of it as light, `uGlow`); sinking into it, the water turns white around you (`uMilk`) and the picture fades to white from 6 m down; you are through at the bottom (about 7 s of breath, well inside one; it cannot reach you down there, so diving in with it after you still gets you out) |
| 2 | Shopping mall after hours | One storey of **hallways and shops**, nothing else. The level lays out its own hallways (`forced`): one per exit region, straight, 8–13 m wide, up to 9.6 m tall, 2–5 blocks long, along x or z in a checkerboard of regions and never in a region's border row, so two never meet and the way between them is through the shops. It decides every block edge itself (`portal`: the hallway running on, or a door, opening or wide entrance). Each hallway block is a band with a row of shop units on each side, fronts open, glazed, grilled half down or shuttered; every other zone is packed with shops in an irregular grid (`units`, `stores`), a dozen kinds with their own fixtures, finishes and light, lit, dim or dark, joined by a spanning tree of doorways and the odd service passage | At one end of a hallway, its last block dark, an escalator still running down through the floor into pure black (below a couple of metres its steps, balustrades and walls are the dark layer, and nothing down there is lit) (`escalator`), fade to black |
| 3 | Housing estate at night | **No zone walls** (`open`): streets between the zones; houses stand inside the hall under a painted sky. The estate is a grid of **courtyards of 4×4 blocks**: range lines run along the block edges at 1 (mod 4) both ways, the blocks either side of a line are the range's (`forced` 1×1 zones of the empty archetype `range`, all keep: `estateBand`), and the 2×2 blocks in the middle of a courtyard are streets of houses (the only place for archetypes, the exit and the start: `estateExit`, `estateStartable`). On every line stands a **range of flats** (`rangePlan`, per stretch of line from crossing to crossing): 30 m deep, centred on the line (so it faces two courtyards), two storeys (ground 0.2–3.0 m, upper 3.4–6.4 m, the upper one as the second interval or as a single interval over solid), a cornice at 7.6 m and the wall above it painted as sky; solid all through where two lines cross. Facades of brick, render or pebbledash (one per courtyard), windows in one rhythm, a door or two that open (a light under the cornice over each), painted front doors. There is **no way straight through**, but it is not a maze either: each face of a range, for each block's length (a **unit**), is a **warren** cut from solid by a BSP (a corridor across it now and then, and big rooms left whole), the same walls on both storeys and different doorways on each (a spanning tree, then about half of the other walls between two rooms as well, so few rooms are a dead end; a wide opening now and then): halls, bedrooms, living rooms, kitchens, bathrooms, laundries, stores, empty rooms and **common rooms** (the big ones, on two-cell columns if they are big enough, a lamp between each four), with wallpaper, tile, lino, carpet or bare concrete and furniture (`furnish`: beds, wardrobes, sofas, shelves, counters, baths, machines, tables), doors painted on the corridor walls. **The way through is lit**: on each floor the rooms on the shortest ways between the doors in, the stair, the doors through the middle and the loggias mostly have their lights on, and the rest mostly do not (light, not markers, shows the way); sometimes a shallow row of rooms along the facade (where the loggias are); maybe a dog-leg stair in a concrete stairwell (lift doors beside its foot, a window at its half landing if it stands against the facade). The two faces' warrens meet at a wall down the middle with a door through it per block (the portal, `estatePortal`; where it is crossed both ways, often a second one), and the block's length is crossed one of three ways: `ground` (about half: the door is downstairs, both ways), `upper` (a quarter: a stair on both faces, the door upstairs, both ways), `climb` (a fifth: a stair on one face only, the door upstairs, and on the other face a **loggia** on the upper floor, its parapet gone for two cells at one end: up, over, and down into the other courtyard, and not back that way; `from` says which face). Every range has a `ground` crossing, so every pair of neighbouring courtyards is a two-way walk. Each unit has two or three doors in from its courtyard; most neighbouring units on one face are joined by a door too, and upstairs, a unit with a stair usually has a loggia or two (a second way down). In front of each facade: a pavement, an empty car park with bay lines, bollards and lit bollards, the ring road. Houses have furniture too. You **wake inside a house** (`wake`, start mode `house`): the room furthest from its open front door, one lamp left on, facing the way out | The one house with every light on (`home`), fade to white; last level, calls `finish()` |

`LEVELS[n]` also carries the level's portal table, group-pattern weights, `start` mode
(`floor`, `pool`, `house`, `hall`; `house` reads the `spawn` its start archetype leaves in the zone data), optional `archPal` (per-archetype palettes), `post` (a pass run
after all portals are carved), `layers` for two-storey levels, `music` (the floor layers the
level's music plays over; main.js measures how much of it is around you), and the hooks of a
level that lays out its own plan: `forced` (the archetype of blocks it places itself, always 1×1
zones), `portal` (decides every block edge, instead of the portal table), `exitAt` (the exit block
of a region) and `startable` (where the start may be).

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
- Cells `[18, 44)²` of a single-block zone are always keep-free — exits live there (not on the
  estate, whose exits and start are in a courtyard's middle blocks; its exit house plans itself
  from `groupSides`).
- **Exits**: one per 5×5-block region (`exitBlock`), except that regions whose exit would lie
  within 7 blocks of the start have none (`START_CLEAR`; `exitBlock` / `exitInfo` return null
  there, so scan two regions around a point, as `nearestExit` does). The start is a block whose
  nearest remaining exit is 7–8.5 blocks (about 160–200 m) away (`_pickStart`). The exit block and the start block are
  forced to be 1×1 zones with dedicated archetypes (`pitroom`/`descent`/`escalator`/`home` and
  `maze`/`startpool`/`hallway`/`wake`). `exitSpot` / `exitInfo` are pure, so the main thread
  knows exit positions without generating, and `World.exitProgress(exit, x, y, z)` says how far
  through the exit a body is (fade amount, white or black, done) so `main.js` has no per-level
  exit code.
- **Open levels** (`open: true`, the estate): there is no wall on zone edges. Instead the outer
  cells of every zone are keep (`road` of them, or per side from the level's `band` hook), so
  streets line up between neighbours, and archetypes build in the interior. On the estate a
  block beside a range line is keep all through (`BAND` = the block up to its street); `streets`
  (the `post` pass) draws the zone's half of the range, the pavement and the car park after the
  keep reset. Everything about a range (its crossings, units, rooms, doors, stairs, loggias,
  furniture, lights) comes from `rangePlan(world, kind, I, J)`, a pure function of the stretch of
  line, so the zones on both faces draw their own halves and agree. Portals on other edges are
  open street (placed clear of any range) and only used by the test; on a line they are the door
  through the middle wall of that block's length, downstairs or up (`up`, with `from`: the face
  whose stair leads to it, -1 both), and every zone's half of the range is checked like any other
  zone (a stair is never split between zones, so the upper storey reachable from it is covered,
  loggias included: the drop from one is a fall onto the pavement).
- **Planned levels** (the mall): something bigger than a zone (a hallway several blocks long) is
  a pure function of the region it lies in (`hallPlan`, hashed per region and cached), so every
  block knows its share of it without generating its neighbours. Its blocks are `forced` 1×1
  zones; the edge between two of them is a portal of kind `hall` as wide as the hallway, and the
  test checks it like any other. The exit (`exitAt`) is at a hallway's end and the start
  (`startable`) in a hallway. The mall's archetypes keep walls and fixtures out of the portal
  mouths themselves and then clear the keep mask (so nothing is reset to the zone palette), and
  `post` (`mallPost`) refinishes the doorways the generic carve cut.

Per-cell data besides F/C: `fm/wm/cm` (texture layer for floor/wall/ceiling — wall faces use the
layer of the *open cell that sees them*, so each room paints its own side), `wat` (water level),
`emi/emc` (light panel emission, colour index, flags 64 = on the floor, 128 = flickers),
`dd` (fake-door faces). Texture layer numbers are shared by convention across levels
(`LAYER` in genlib; 5 plaster, 8 door, 9 dark, 10 special, 11 sky, 15 light panel); the rest are
per level (see `paint` in textures.js). The estate uses all 24 (20–23 are the ranges' wallpaper,
bathroom tile, kitchen lino and concrete) and paints 9 as pebbledash, since it has no use for the
dark layer.

## The thing

One creature per level at most, `src/monster.js`, tuned entirely by `TUNE` at the top of that file.

- **Arrival** (`state: pending → stalk`): 30–40 s into a level (25 s more on level 0), then again
  75–135 s after each chase, and 1–6 s after it left unseen, so a room ahead may hold it at any
  time. It lies in wait 16–50 m ahead, within 45° either side of *your way*: the average, over
  the last 5 s, of where you walked and where you looked (`track` / `heading`, sampled every
  0.25 s). Never more than 100° off where you look as it arrives (never behind you), and always
  somewhere you cannot see from where you stand (a room by your way, round a corner). It checks
  it can fly to you, and puts its legs down out of your sight; if any part of it would be on
  screen it tries elsewhere.
- **Lurking**: it does not come to you. It waits where it arrived, perfectly still, and rattles
  and croaks now and then. Nothing it does brings it into view: any settling of the body and every
  leg swing is posed in advance and refused if any bone would show (`hiddenAt`, `swingHidden`).
  "Out of sight" there (and when it arrives) is judged from anywhere within `WIDE` (6 cm) of the
  lens, since the operator sways even standing still; and a line of sight is checked through every
  cell it crosses (`clear`), never in steps, which would see through the corner of a wall.
  If any of it (body or any bone of any leg) is on your screen for 0.22 s, it has been seen. If you
  get within 9 m without seeing it, if it has been more than ~110° off your way for 2.5 s (you
  went another way), or after 15–35 s (longer if it is far off), it leaves with a skitter and
  soon waits somewhere else ahead.
- **Spotted** (`state: spot`): once seen, its eyes open and the chase starts 0.6 s later, or 0.2 s
  if its body (its head) was in view at that moment; looking away does not stop the clock. Seen
  only by a leg, it uses those 0.6 s to scuttle (up to 12 m/s, at most 6.5 m of the way, never
  within 7 m of you) to the nearest place where its body is well inside your view: a
  breadth-first search through the air around it, any way including up and down, round a door
  jamb if it must (`reframe` / `findFrame`).
- **Moving**: the body floats halfway between floor (or the surface of any water) and ceiling
  (`hover`; under a ceiling higher than 5.8 m it keeps to 2.9 m up) and flies:
  routes are A* over bands of air (nav.js, fly mode), so it crosses pits, water, railings and the
  voids between storeys, but never walls, windows or slabs. Climbing costs it speed, and hauling
  itself over an edge you would have had to walk round slows it to 55% for half a second; water
  under it slows it exactly as it slows you (`wade`: down to `SWIM_SPEED` over deep water, while
  you swim), and in a low, narrow place (a ceiling under 3.2 m and a wall within 0.8 m: a
  doorway, a corridor of flats) it has to fold itself through and goes at 75% (`cramped`). That is
  what keeps runners able to escape, in the open and in the estate's warrens. It never goes into water: over it its
  body keeps at least 0.8 m above the surface (`dry`) and its feet stand on the surface (foot rays
  treat water as solid; a foot coming down on it is a plop). Over a swimmer it comes in low, no
  more than 2.3 m above your feet.
- **Chase**: it screams, then lunges at 9 m/s, but only while you keep looking at it and never
  inside 7 m (longer when first seen from far off). Seen from further than 25 m, it then comes at
  8 m/s until it is within 25 m (at most 12 s; it does not give up meanwhile). After that it
  flies at 5.7 m/s and tires after 16 s. You run at 6.0 while chased
  (`playerBoost` 1.2). It follows its routes, or comes straight at you when it can (halfway up
  the air you stand in, or at your face in a tall hall), rising or sinking as it comes. It
  would give up if you are 38 m away (or 5 m further than where the chase began), out of sight
  for 10 s and 20 m off, or after 26 s and 15 m off — but it only goes while nothing of it is on
  screen, and then it is simply not there (no sound; the darkness it carried lifts slowly).
- **Camping**: if your eyes go under water while it chases you (or you are under when the chase
  starts), it cannot reach you (a head whose eyes are more than `safe` 0.2 m under is out of reach,
  so the catch never passes through the surface). It comes over the water above you and hovers
  there, low (`campY` 0.9 m over the surface; if a wall keeps it from coming down right over you,
  it comes down beside you, never staying up in the middle of a tall hall), following you wherever you swim under it at its full
  chase speed (no tiring, no slowing over water: swimming the length of a canal under water does not
  shake it). Its screams stop; instead it waits in a quieter register (voice.js `wait`), its feet
  tapping restlessly on the water. While it camps the chase's give-up rules are suspended (it does
  not tire, lose sight, get stuck or leave), and the chase goes on: no pausing, the heartbeat, the
  failing lights. It ends one of three ways: your head comes up within its reach (caught, as
  usual); you stay down until you drown (`BREATH`); or you come up out of its reach (rare: it keeps
  up), and `campHold` 0.6 s later the ordinary chase resumes where it left off.
- **Caught** (within 1.5 m across, no more than 1.8 m above or below your chest, nothing between,
  and your head out of the water): the camera is wrenched to face it for 0.3 s with a last
  scream of its own (`voice.kill`: a shriek choked into a gargle, close and almost dry, both
  reverbs pulled out from under it), the audio cuts to hiss and the end-of-footage card offers "next footage" (a new world,
  from `?level`).
- **Darkness**: light dies in a ball 8 m across around its body and under each foot (`uDark`,
  `uFeet` in the world shader; it fades in over a couple of seconds so it never pops into view),
  and a camera-facing haze darkens the air around it.
- **During a chase**: lighting fails in patches level-wide (`uPanic` in the world shader), the
  lens widens and fringes and the picture goes dark from the edges in, in uneven waves, on every
  heartbeat and now and then almost to black (`uFear` in post). The heartbeat is loud and closes
  the world's sound down on each beat (the master low-pass). Letting go of the mouse shows "not
  now", which is torn away 1 s later — no fade, the sound slams back, a scream, a hard camera
  jolt; further pauses do nothing until the chase is over (then a refused pause happens).
- **Legs**: twelve, of three kinds (6.2–7, 5–6 and 4–4.8 m), thick, and most of them reach as far
  as they can, so there is nearly always a foot on the floor or the ceiling a long way off (in a
  hall too tall for the up-reaching ones, they come down). Each foot stays planted until the body,
  projected ahead along its route, has left it behind; then it ray-casts from that point ahead
  for floor, wall or ceiling and steps there (the hip must reach it in a clear line), never with
  both neighbours in the air. Knees bend toward open air (a few candidate planes are tested
  against the cells).
- **Drowning** is not the creature's doing: 20 s with your eyes under water (`BREATH`, player.js;
  coming up resets it) and the footage ends the same way, without the scream: a last breath that
  is water (`audio.drown`), then the audio cut and the end-of-footage card. From 10 s the picture
  goes dark in pulses from the edges in (`uBreath`), each a thud in your ears (`audio.strain`),
  faster and darker until it is black at 20 s.
- Change `TUNE`, then run the encounter test: it fails if a frozen or walking player escapes, if
  runners mostly do not, if the spotted delay is off, if it is in reach and does not catch, if it
  ever has someone whose head is under water, if it does not camp over a diver or gives up over
  one, if a diver who stays down does not drown or one who comes up under it is not caught, or if
  any fairness rule breaks. It also reports how often a creature seen only by a leg got its body
  on screen before it came.

## The operator and the tape

The player is someone holding a camcorder, and the picture is what that camcorder recorded.
`doc/camcorder.md` explains it in depth (the numbers, the order of the passes, where to tune what);
the rules are here.

- **Input is a wish, never a pose.** Mouse travel moves a gaze target (`aim.js`); movement keys
  ask the legs for a pace and name a way to go (`legs.js`): a second key added or let go while
  moving bends the path round a curve (`curve`, a limited sideways force, more for a sharp turn),
  never a stop and a start, which shoved the body sideways at over 1.5 g and rolled the picture
  6–9°. Only a wish against the motion, or any change of way with the creature behind you, is a
  cut (the runners in the encounter test need it). The camera pose comes out of the body: legs → pelvis →
  spine → neck → arms → grips → case (`handheld.js`). Nothing may write the camera or the player's
  velocity directly in play (level loads, teleports, noclip and the catch wrench are the only
  exceptions).
  "Snappier" controls are a regression: small corrections still land at once, a 180° takes
  about 0.38 s, and `test/footage.test.mjs` holds those numbers at 20–144 fps.
- **One clock.** The walker, the legs and the operator advance together in substeps of at most
  1/120 s (`Player.update`). Integrate in `advance`, never once per frame, or the feel changes
  with the frame rate.
- **Nothing jumps.** Every joint is a driven spring (`Joint`) or a solved chain with fixed bone
  lengths (`bend`); a hard constraint that can let go (a foot lifting) must hand its velocity to a
  spring, not snap (see `sag`). A pop in the skeleton reaches the camera filtered, but it still
  reads as a mechanical hitch.
- **Sight goes through the lens.** The creature's sight tests and the encounter test use the
  pose about to be drawn. Keep lens travel to a few centimetres: when the lens swayed sideways,
  the estate's doorways let a runner see round a corner early and one escape became a catch.
  Standing still it must stay within half of `WIDE` (monster.js), which the footage test holds.
- **The operator is never still and never the same.** The frame wanders off the gaze, more the
  harder the body works, and settles when they hold a shot; standing, they shift their weight
  every few seconds; running, the arms swing the case once a stride (harder in a chase); every
  step lands differently, a running foot sometimes catches (`stumble`, camera only: it never slows
  you), steep angles make the wrists shake, and seeing the creature makes them flinch
  (`handheld.flinch`). Variation comes from `frand` on the step count and from `vnoise`, never
  from `Math.random`, so the simulation stays deterministic for the tests.
- **The lens and the frame.** `LENS` (handheld.js): 52° vertical, 4:3. The picture plays between
  black bars on a wider screen, and so does its fade (`resize` in main.js); every camera, the
  tests' included, takes its field of view and shape from `LENS`.
- **Noise belongs to the sensor, wear to the tape.** Grain enters in linear light before gain,
  white balance and clipping (`PICKUP`), dark areas noisier than bright ones; it is never laid
  over the finished image. The tape's bandwidth is fixed in lines (576), not screen pixels, and
  its faults (`RECORD`) act on the recorded signal: streaks, blotches, dropouts, head switching,
  the hum bar, and the tracking slips and line jumps that `post.faults` times on the CPU (paused,
  a bar of noise stands in the still frame).
- **Focus is a motor.** The autofocus (`METER`, second texel) waits until the middle of the frame
  is soft enough to notice, then drives past the subject and back; in poor light it is slower,
  overshoots and hunts in bouts. The blur follows each pixel's distance from that focus (in
  inverse metres) in `shutter`.
- **Layers in the order a tape gets them.** The camcorder's clock is written into the picture
  after the camera (`final`, `tStamp`) so it wears with the tape; the deck's words go over the
  playback (`display`, `tOsd`) and stay clean; the black bars are the screen's.
- **Discontinuities are cuts.** After `player.spawn` call `handheld.reset(player)`, and after
  any teleport or level load `post.cut()`, or the shutter blur and the iris see a jump as motion.
- **The microphone is in the case.** Handling sounds go to `master` dry (no room reverb) and
  stop (`quietHands`) whenever the simulation does: pause, catch, drowning, level change, noclip.
  Footsteps take the floor under the landing shoe (its `step` event), not under the hips.

## Rules that keep it safe

`npm test` models the player as a 2×2-cell footprint (radius 0.28 m cannot pass a 1-cell gap) and
checks, per zone: all portals mutually reachable, and every node reachable by generous moves can
walk (or swim) back.

**Swimming** (`genlib.js`; the same rule in the test, `nav.js` and `player.js`). In water more
than `SWIM` (1.3 m) deep over the floor, holding Space keeps you at the surface: a footprint
stands on `support(F, wat)`, the floor or the water surface minus `SWIM`, so you float with your
eyes about 0.3 m above the surface and need 0.45 m of headroom over it. That surface swimmer is
what the model checks (nav.js routes it, and the scripted players in the encounter test hold
Space). You swim at `SWIM_SPEED` (75%) of your pace on land (running and fear still count);
wading slows you down to that and no further (`wade`). You get out of deep water by swimming
into an edge whose floor is at most `CLIMB` (0.3 m, a riser) above the surface: in the model, a
swim node may step to a valid node two cells off (or one) whose floor is no higher than that.
Getting in is a drop, as anywhere.

Let go of Space and you sink, fast (player.js: `SINK` 2 m/s, plus `SINK_K` 0.06 m/s for every
metre under, at most 3.4), as far as the water goes; under water you move at `UNDER` (85%) of
your swimming pace, and Space swims you back up at `RISE` 3.6 m/s. Your eyes can be under for
`BREATH` 10 s before the picture starts to go and 20 s before you drown. So the bottom of a 6 m
pool and back is about 3.5 s, 12 m about 7.5 s, 16 m 10 s, and the bottom of the deepest wells
(30 m) 18 s: there and back only just, and not at all if you linger. The
freedom to sink never traps anyone, because every cell column is one open interval (nothing
overhangs on the baths): straight up is always the way back to the surface node you came down
from, provided nothing comes lower over deep water than a swimmer's head. `test/gen.test.mjs`
checks that (`C - wat >= 0.45` over all water deeper than `SWIM`), and player.js stops a rising
body under any ceiling rather than pushing it sideways. How deep water is does not matter to the
model; only the surface does.

On two-storey levels a node is a footprint *on one storey*; you can only change storey where the
two spaces are not both present in a shared cell (i.e. by stairs, never through a deck).
Things learned the hard way:

- Passages must be **≥ 2 cells wide**. Adjacent cells are climbable up to 0.3 m; generated steps
  are 0.2.
- Stairs cut into a platform or basin need two cells of untouched floor around them, or two
  flights can wall off a pocket (see `ARCH.plinths`).
- For free-form height, make the field 1-step Lipschitz (see the min-plus envelope in
  `ARCH.hills`) or derive it from a distance field (`ARCH.terrace`); both are walkable by
  construction.
- Round shapes: give each ring of a dome or pool one riser (`ceil(R - dist)`), which is
  walkable by construction. Free-form water or sunken areas can use `fillTraps` to fill back
  anything a 2×2 footprint could not leave.
- Deep water (over `SWIM`) may have sheer sides, since you can climb out onto any floor up to
  `CLIMB` above it; but the model only climbs out across a *straight* edge (a 2×2 swim footprint
  and a 2×2 dry one side by side), so cut flooded runs square across a straight stretch, keep any
  floor you climb onto at least two cells deep, and put openings into round pools or moats due
  north, south, east or west of their centre, where a round edge runs straight for a few cells.
- Water you can stand in (wading) is reached by risers, or lies next to deep water at the same
  level: a sheer-sided wading pit is a trap. So is a one-cell sliver of dry floor between two
  flooded stretches; flood it.
- Carved archetypes keep clear of vestibules (`interior` in arch-baths.js), and every doorway's
  way in must meet the network squarely, at least two cells wide: a one-cell contact is pruned.
  `build` ends with `seal`, the test's own model run on the zone alone, which fills back pockets a
  body could get into but not out of; it should find nothing (`SEALED` counts), so treat a fill
  as a bug to fix at the source.
- Furniture in the estate's flats and houses (`furnish`): against a wall a cell clear of any
  doorway in it, in a corner only if the wall round the corner has no doorway beside it, two cells
  clear of other pieces, three cells left in front; a table three cells clear of every wall; never
  under a room's lamp (it would put it out) or on a painted door.
- Fixtures (the mall's shelves, counters, tables): anything free-standing stands at least three
  cells in from the walls with at least two cells between pieces, and shelving goes against a
  wall only where the wall is solid two cells either side, so a clear aisle runs round every
  room past every doorway (`furnish`).
- A cell paints every wall face it sees with its own `wm`, and lights it with its own light,
  taken near its floor. So paint a fixture's sides from the aisle cell in front of it (never
  from a cell that also faces a room wall: it would paint the whole wall), and do not let a deep
  cell face a tall wall (it draws all of it, dark): close a deep well with a parapet instead.
- After touching `worldgen.js` or an `arch-*.js` file, run `npm test` (pass a larger radius, e.g. `node
  test/gen.test.mjs 14`, for more coverage) and dump a few zones to look at them (`TRAPS=1` shows
  where the trap footprints are).

## Adding things

- **Archetype**: add `X.name = { H(r, level, blocks), gen(c, r) }` in the level's `arch-*.js`
  file (or `ARCH` in worldgen for shared ones), give it a weight in `LEVELS[n].arch` (and an
  entry in `SIZEW` if it should prefer big or small zones). Use `c.keep`/`c.anyKeep` to stay out
  of vestibules, `c.panel`/`c.lightGrid` for fixtures (validated later; `c.light(x, z, w, d,
  { ghost: true, y })` is light with no fixture, from somewhere you cannot see), `addWater` where there
  is water. On the baths, an archetype carved out of solid draws on a `Plan` and finishes with
  `ensure` (prune, reconnect stray doorways) and `build` (cells, then `seal`).
- **Level**: add an entry to `LEVELS` (worldgen), `LOOK` and a `UV_SCALE` row plus a `paint`
  branch (materials, textures), `AMBIENT`/`BOUNCE`/`GAIN` entries in chunkgen, an ambience
  branch and event set in `audio` (plus its per-level arrays in `update`: cue gain, reverb, event timing), a `SURFACE` row in `main.js`,
  and `exitInfo`/`exitSpot`/`exitProgress` cases in `World` for how its exit is passed. The last level's exit calls `finish()` (main.js does it
  from `LEVELS.length`).
- **Surface**: paint a free layer in `textures.js` (up to `NL` = 24), set its scale in
  `UV_SCALE`, and map it to a footstep kind in `SURFACE` if it should not sound `hard`.

## Conventions and pitfalls

- Plain ES modules, no bundler, no TypeScript. `worldgen.js` and `chunkgen.js` must stay free of
  three.js and DOM so they run in the worker and in Node.
- Lighting is baked per block from fixtures within 13 m; there are no runtime lights. Brightness
  is tuned by `GAIN`/`AMBIENT`/`BOUNCE` in chunkgen and `exposure` in `LOOK`. Level 0 is meant to
  be dingy, not bright.
- Distance: on top of each level's own fog, everything (world, water, the creature) fades into
  the level's background colour `LOOK[n].clear` between `FAR` (66 and 110 m, materials.js), short
  of the 120 m the streamed blocks always reach, so the edge of the loaded world is never seen.
  Keep `clear` a dim version of the level's haze (about a tenth of it), not black, or a long
  view ends in a hole.
- Keys use `event.code` (physical position), so WASD and ZQSD both work unchanged.
- Coordinates: world metres = cells × 0.5; y is up; yaw 0 looks toward −z.
- Changing how hashes are consumed changes every world; that is fine, but re-run the tests.
