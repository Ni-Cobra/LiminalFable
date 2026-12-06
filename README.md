# Liminal Fable

A short first-person walk through four endless, procedurally generated liminal spaces — carpeted
offices, tiled baths, a shopping mall after hours, a housing estate at night (three.js, no assets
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

`WASD` / `ZQSD` (or arrows) move · mouse look · `Shift` run · `Space` swim (hold it in deep water,
or you sink) · click to enter, `Esc` to release the mouse.

Each level hides a rare way out. Listen for it. Pausing works, mostly.

## How the world is built

- `src/worldgen.js` — the world is an infinite field of 0.5 m cells, each with a floor and a
  ceiling height (and, on the estate, a second open interval above it, for the air over a roof).
  Walls, stairs, pits, windows, door headers, pools and light wells are all just floor/ceiling
  patterns. Space is cut into 24 m blocks, merged into zones of 1–4 blocks;
  each zone gets a base level from low-frequency noise and an archetype. Every zone boundary owns
  a door/opening/grand portal derived from a hash of the edge, with a stair vestibule when the
  two sides sit at different heights.
- Each level generates differently, not just looks different (`src/arch-*.js`): the offices are a
  lattice of rooms; the baths are carved out of solid, with no doors: bending tiled corridors,
  lap pools, ring corridors, changing cubicles, pools stepping down weir by weir, and water
  deep enough that you have to swim; the mall is nothing but long, empty hallways that never
  meet and an irregular grid of shops between them, each its own kind with its own fixtures and
  light; the estate has no zone walls, just streets, and houses standing inside the hall under a painted
  sky, in courtyards walled in by ranges of two-storey flats thirty metres deep with no way straight
  through: warrens of flats, corridors, kitchens and stairwells, crossed by a door somewhere deep
  inside, or up the stairs and over, and sometimes only one way, off a balcony whose parapet has
  gone. You wake up in one of the houses.
- `src/chunkgen.js` — bakes lighting per block (each fixture is ray-tested through the cells, per
  storey, then diffused for bounce) and meshes it. Runs in a worker (`src/worker.js`).
- `src/audio.js` — synthesised ambience, footsteps per surface, distant events, the mall's music
  and the exit cue.
- `src/monster.js`, `src/nav.js`, `src/voice.js` — the creature: a floating body that carries a
  darkness with it, whose twelve legs (up to 7 m) find their own footing on floors, walls and
  ceilings (procedural foot placement and IK), route finding through the air it can fly in, and
  a voice synthesised from random gestures, doubled lower and drowned in its own reverb.
- `test/gen.test.mjs` — `npm test` generates thousands of zones and checks that every portal is
  reachable on foot (on both storeys) and that nothing you can fall into is impossible to walk out
  of. It also checks the route finder, and simulates hundreds of encounters with scripted
  players to make sure the creature is beatable by running and never unfair.

Debug: `?seed=1234` fixes the world, `?level=0..3` picks the level, `?monster=0` keeps the
creature away, `?debug=1` skips the pointer lock (and exposes `window.__game`).
