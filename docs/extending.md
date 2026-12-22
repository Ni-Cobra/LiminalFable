# Adding things

Checklists for a new archetype, level or surface. Part of the agent docs; start at
[AGENTS.md](../AGENTS.md).

- **Archetype**: add `X.name = { H(r, level, blocks), gen(c, r) }` in the level's `arch-*.js`
  file (or `ARCH` in worldgen for shared ones), give it a weight in `LEVELS[n].arch` (and an
  entry in `SIZEW` if it should prefer big or small zones). Use `c.keep`/`c.anyKeep` to stay out
  of vestibules, `c.panel`/`c.lightGrid` for fixtures (validated later; `c.light(x, z, w, d,
  { ghost: true, y })` is light with no fixture, from somewhere you cannot see), `addWater` where there
  is water. Mark a light the place depends on `stay: true`, or a power cut may take it. On the baths, an archetype carved out of solid draws on a `Plan` and finishes with
  `ensure` (prune, reconnect stray doorways) and `build` (cells, then `seal`).
- **Level**: add an entry to `LEVELS` (worldgen), `LOOK` and a `UV_SCALE` row plus a `paint`
  branch (materials, textures), `AMBIENT`/`BOUNCE`/`GAIN` entries in chunkgen, an ambience
  branch and event set in `audio` (plus its per-level arrays in `update`: cue gain, reverb, event timing), a `SURFACE` row in `main.js`,
  and `exitInfo`/`exitSpot`/`exitProgress` cases in `World` for how its exit is passed. The last level's exit calls `finish()` (main.js does it
  from `LEVELS.length`).
- **Surface**: paint a free layer in `textures.js` (up to `NL` = 24), set its scale in
  `UV_SCALE`, and map it to a footstep kind in `SURFACE` if it should not sound `hard`.

