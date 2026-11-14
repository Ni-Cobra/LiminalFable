# Liminal Fable

A short first-person walk through two endless, procedurally generated liminal spaces
(three.js, no assets — geometry, textures, lighting and sound are all generated).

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

`WASD` / `ZQSD` (or arrows) move · mouse look · `Shift` run · click to enter, `Esc` to release the mouse.

Each level hides a rare way out. Listen for it.

## How the world is built

- `src/worldgen.js` — the world is an infinite heightfield of 0.5 m cells, each with a floor and a
  ceiling height. Walls, stairs, pits, windows, door headers, pools and light wells are all just
  floor/ceiling patterns. Space is cut into 24 m blocks, merged into zones of 1–4 blocks; each zone
  gets a base level from low-frequency noise and one of ten archetypes (partition maze, offices,
  pillar hall, terraces, plinths/pools, arcades, stepped dunes, void halls, plus the two exits).
  Every zone boundary owns a door/opening/grand portal derived from a hash of the edge, with a
  stair vestibule when the two sides sit at different heights.
- `src/chunkgen.js` — bakes lighting per block (each fixture is ray-tested through the heightfield,
  then diffused for bounce) and meshes it. Runs in a worker (`src/worker.js`).
- `src/audio.js` — synthesised ambience, footsteps per surface, distant events and the exit cue.
- `test/gen.test.mjs` — `npm test` generates thousands of zones and checks that every portal is
  reachable on foot and that nothing you can fall into is impossible to walk out of.

Debug: `?seed=1234` fixes the world, `?level=1` starts on the second level, `?debug=1` skips the
pointer lock (and exposes `window.__game`).
