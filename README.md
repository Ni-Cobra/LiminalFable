# Liminal Fable

A short first-person walk through six endless, procedurally generated liminal spaces — carpeted
offices, tiled baths, a shopping mall after hours, a sports centre full of climbing walls, an indoor playground, an airport at night (three.js, no assets
— geometry, textures, lighting and sound are all generated). Something with twelve legs is in
there with you. If you see it, run.

## Run

```
node serve.mjs          # then open http://localhost:5173
```

Any static file server works (`python3 -m http.server`); it just can't be opened from `file://`.
Nothing to install: three.js is vendored in `vendor/`.

## Build a distributable

```
npm run dist            # writes dist/ (index.html, src/, vendor/) — a static site, host it anywhere
```

There is no bundling step; `dist/` is just the files the browser needs, without tests or tooling.

## Controls

`WASD` / `ZQSD` (or arrows) move · mouse look · `Shift` run · `Space` jump, or get up onto something · hold `Space`
to climb a wall with holds, or to swim up · click to enter, `Esc` to release the mouse.

In front of anything up to the height of your chest (1.5 m), `Space` gets you up onto it, or over it. Otherwise it is a jump: standing still
a small hop, on the move up to 3 m across a gap, or 4.6 m at a sprint. Falling into deep water takes you under even with
Space held. You can stay underwater as long as you like. Hold Space to come back up,
swim into a low edge and keep moving to climb out. You can keep Space held until
you're on dry ground. Release it and press again to jump.

You walk up anything half a metre high. In front of climbing holds, hold Space to take hold of them: you hang on for as
long as you hold it, and let go when you let go. Meanwhile forward goes up, back goes
down, left and right go along, and Shift climbs twice as fast. Keep holding the same keys and you carry on round corners,
out along roofs and over the top. You can catch a wall out of
a jump, or again on the way down if you have not fallen far. Once you stand on something, press Space anew for the next wall.
A ladder is climbed the same way: swim into it with Space held, or press Space at its top on your way over the edge to go down it.

Walk at the wall right beside a doorway and you will find the doorway. The camcorder's light comes
on by itself in the dark.

On a touch screen: hold the arrows at the bottom left of the picture to move, drag anywhere
else to look, tap the top left to pause, tap the fast-forward mark at the top right to go to the
next level. You run unless you stop, jumps happen by themselves, walking into a climbing wall climbs it
and lifting your finger off the arrows lets go of it,
and in deep water you swim up while you move (let go and you sink).

Each level hides a rare way out. Listen for it. Pausing works, mostly. If you are caught, the
next tape starts on the same level.

## How the world is built

- `src/worldgen.js` — the world is an infinite field of 0.5 m cells, each with a floor and a
  ceiling height (and, in the sports centre, up to three more floors with their own ceilings above it).
  Walls, stairs, pits, windows, door headers, pools and light wells are all just floor/ceiling
  patterns. Space is cut into 24 m blocks, merged into zones of 1–4 blocks;
  each zone gets a base level from low-frequency noise and an archetype. Every zone boundary owns
  a door/opening/grand portal derived from a hash of the edge, with a stair vestibule when the
  two sides sit at different heights, or a climbing wall when they are too far apart for stairs.
- Each level generates differently, not just looks different (`src/arch-*.js`): the offices are a
  lattice of rooms; the baths are carved out of solid, with no doors: bending tiled corridors,
  lap pools, ring corridors, changing cubicles, pools stepping down weir by weir, and water
  deep enough that you have to swim, all of it in large flat sections at different heights (`src/sections.js`) that meet at
  stairs, ladders and falls into deep water; the mall is long, empty hallways that never
  meet and an irregular grid of shops between them, each its own kind with its own fixtures and
  light, and here and there behind them an atrium, a cinema, a food hall or a loading bay; the sports centre is a climbing gym without end, up and down as much as sideways: white walls
  leaning at any angle, overhangs and roofs, with whole floors of rooms set into it 48 m apart that you climb between. The rooms are
  stadiums up to 96 m across, of grass, sand and boards with lines painted all over them that mean nothing, rooms of weight machines, changing rooms, squash courts, corridors lined with
  doors and corridors that cross over and under each other; most of a floor is that, and the gym comes up between them here and there. The playground, which comes after it, is built so that
  down is easy and up is work: floors that end over deep pits of balls, and slides you can go down. (Another level, a housing estate at night, is
  still in the code but no longer part of the game: `?level=4`.)
- The archetypes lay out their own furniture: offices, shops, flats and
  changing rooms fit their own fixtures to the room plans. The same seed recreates the layout,
  right down to the gaps in the stock on the shelves.
- `src/bake.js` bakes light per storey in a worker. It traces each fixture through the
  occupied cells, stores the direction of incoming light, and diffuses the bounce; `src/chunkgen.js` makes the mesh.
  `src/details.js` fits windows, trim, pipework and other details to the finished architecture.
  Furniture keeps its solid footprint for collision and pathfinding. The mesh contains the
  actual floor underneath it, even where an object spans two blocks.
- `src/models.js` describes the parts of each model in metres. `src/instances.js` batches them
  by shape and drops the smallest details at a distance.
- `src/textures.js` paints colour, surface relief and roughness for each level.
  `src/materials.js` shades these surfaces with the baked light, wear and moving caustics.
  `src/reflection.js` traces the view through the cells to find visible water and polished
  floors. It mirrors static scenery at up to four heights, so several pools in a cascade
  can reflect their lights together. The creature stays out of the mirrors to avoid giving it away.
  `src/post.js` adds depth-based contact shadows and bloom before recording the picture.
- `src/water.js` propagates waves on a small patch of the pool around you. A fall throws
  up a sheet of water and spray. The drops land and start smaller ripples of their own.
  Each arm pulls a trail of foam through the water. A last kick sends another wave
  across the pool while the camcorder rests on the tile.
- `src/lens-water.js` tracks water on the glass. When you surface, a sheet drains away
  and drops run together, leaving clear tracks through the condensation. Tilting the
  camcorder as you pick it up changes which way they run.
- `src/player.js` advances the operator, collisions and swimming in steps of at most 1/120 s.
  Buoyancy and drag slow the plunge as you sink into the 16 m arrival pool.
  `src/jump.js` measures the gap during the last stride and sets the push at takeoff.
- `src/holds.js` decides which holds are bolted to each climbing wall, in routes of one colour, and
  their shapes. `src/climb.js` climbs them, at any angle: one hand or foot at a time reaches for a hold that is
  really there, and no two moves are the same. `src/solid.js` gives it the exact faces round the body, so it turns
  from one wall onto the next and never ends up inside one.
  The creature tests visibility from the lens, even while the camcorder rests on the tiles
  as you climb out.
- `src/post.js` and `src/tape.js` simulate a PAL camcorder and a worn tape played back on a
  deck. The picture is 4:3, through a wide-converted camcorder lens (52° vertical), and plays
  between black bars on a wider screen. The iris and white balance follow the scene at
  different speeds. The autofocus is contrast-detect: it waits until the middle of the frame
  goes soft, drives the lens past the subject and back, and hunts in poor light. Near walls
  and far rooms blur by how far they are from that focus. Camera motion during the shutter
  interval comes from the depth buffer and the previous view. Photon and read noise enter before
  gain, white balance and clipping, and a very bright light smears down its CCD column. A little
  of the previous field survives in still areas. The tape uses 576 active lines, staggered
  exposures at 50 fields per second, long-play brightness and colour bandwidths, ringing and a
  faint echo, line jitter, streaky noise and colour blotches, dropouts, head switching, a hum
  bar and fields that jump a line. Now and then the tracking slips and a band of torn lines
  drifts through the picture.
- `src/osd.js` draws the only text on the picture: the camcorder's date and time, which it wrote
  into the picture as it recorded and which wears with the tape, and the playback deck's
  PLAY and PAUSE. Each world is a different night between 1994 and 1999.
- `src/ambience.js` has each level's own sound: what is always there, distant events, the mall's music and exit cues.
  `src/audio.js` plays it, and synthesises the operator: steps, swimming, climbing, breath.
  The microphone picks up the case, strap and operator as well as the room. `src/footsteps.js`
  synthesises heel and forefoot impacts, surface resonance and friction for each step.
- `src/recording.js` is what the sound goes through after the microphones: its place from left to right
  (the tape is stereo, so you find a sound by ear),
  the camcorder's automatic level control, which pumps after anything loud and brings a quiet
  room up, and a worn tape played back on a deck (saturation, wow and flutter, a narrow boxy
  band, hiss and hum, dropouts, and a warble whenever the picture's tracking slips).
- `src/monster.js`, `src/nav.js`, `src/voice.js` — the creature: a floating body that carries a
  darkness with it, whose twelve legs (up to 7 m) find their own footing on floors, walls and
  ceilings (procedural foot placement and IK), route finding through the air it can fly in, and
  a voice synthesised from random gestures, doubled lower and drowned in its own reverb.
- `test/gen.test.mjs` — `npm test` generates thousands of zones and checks that every portal is
  reachable on foot (on every storey, up climbing walls where there are any) and that nothing you can fall into is impossible to walk out
  of. It also checks the route finder, climbs hundreds of real walls, lets a climber loose in the gym with random keys, and simulates hundreds of encounters with scripted
  players to make sure the creature is beatable by running and never unfair.

Debug: `?seed=1234` fixes the world, `?level=0..3` picks the level (4: the unused estate), `?monster=0` keeps the
creature away, `?debug=1` skips the pointer lock (and exposes `window.__game`).
With `node serve.mjs --debug`, press **V** to switch between the tape and a clean view
of the scene. The camera follows the same motion in both views.

## The camera operator

Mouse travel sets a target in `src/aim.js`. A minimum-jerk trajectory carries the gaze there.
Moving the target partway through a turn preserves the current velocity and acceleration.
The neck leads the torso. Small glances can leave the feet in place. A big turn needs a pivot.

Movement keys request a pace and direction. Held together they name a direction to go. Adding
or releasing a second key while moving bends the path into a curve with a limited sideways
force. A sharp turn plants a foot for a cut, and with the creature behind you every change of
direction is a cut. In `src/legs.js` a 74 kg body accelerates and brakes
through its supporting foot. The other foot aims ahead, checks the floor and takes the load
at contact. The hips sink into each heel strike and straighten on a spring when a foot
lifts. Running includes time with both feet off the ground.
Each footfall carries its own position-dependent floor finish, water depth and impact
strength into the audio system.

`src/handheld.js` models the spine, neck, arms and two grips. Their unequal travel turns and
rolls the case. The operator never points the camera exactly where they look. The frame drifts
more the harder the body works and settles when they stand still to hold a shot. Standing, they
shift their weight from foot to foot every few seconds. Running, the arms pump and swing the
case once a stride, harder in a chase. Every step lands a little differently, a running foot
sometimes catches, steep angles make the wrists tremble, and seeing the creature makes them
flinch. `src/kinematics.js` solves the knees and elbows with fixed bone lengths.
This is a reduced model. A single collision hull keeps the walker inside the world, and
individual limbs have no collision shapes. With `?debug=1`, inspect `__game.player.body` for the
joint positions, support loads, gaze target and lens pose.

The design draws on [Flash and Hogan's work on reaching](https://graphics.cs.cmu.edu/nsp/course/15-464/Fall05/papers/flashHogan.pdf),
[SIMBICON's stance and swing control](https://people.cs.ubc.ca/~van/papers/2007-siggraph-simbicon.pdf),
[physical first-person cameras](https://www.cs.ucr.edu/rgl/papers/physcam.pdf) and
[Foi et al. on sensor noise](https://pubmed.ncbi.nlm.nih.gov/18784024/).

## Check the recording

`node test/footage.test.mjs` checks turns at 20–144 fps, stopping distance, foot contacts,
limb lengths, wall collisions, key combinations, cornering, the lens of an operator standing
still, the camcorder's clock, generated shoe waveforms and recording history across cuts.
It runs as part of `npm test`. For a listening check, walk the mall concourse and turn into a
shop. Listen for changes underfoot, the strap catching on a fast stop and the room coming
back up when you hold still.

## Check the models

`npm test` includes `test/render.test.mjs`, which checks the worker's mesh buffers, level of
detail counts, furniture footprints, floor continuity across seams and reflection cameras
as the player moves through doorways and over water. It runs in Node.

For a separate model inspection, `tools/studio.mjs` sends the same dimensions, finishes and
part transforms to [Sculta](https://github.com/wrong-nebula/sculta). Supply the model name,
width, depth and height in metres. For example, to render the office terminal from four angles,
run the following command. Only this optional preview uses npm to fetch Sculta.

```sh
node tools/studio.mjs desk 2 1 0.8 | npx --yes --package=sculta-3d@0.4.7 sculta eval --strict --scene --render desk.png
```
