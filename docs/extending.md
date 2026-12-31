# Adding things

Checklists for a new archetype, level or surface. Part of the agent docs; start at
[AGENTS.md](../AGENTS.md).

- **Archetype**: add `X.name = { H(r, level, blocks), gen(c, r) }` in the level's `arch-*.js`
  file (the name must be no other level's, or loading throws), give it a weight in `LEVELS[n].arch` (and an
  entry in `SIZEW` if it should prefer big or small zones). Use `c.keep`/`c.anyKeep` to stay out
  of vestibules, `c.panel`/`c.lightGrid` for fixtures (validated later; `c.light(x, z, w, d,
  { ghost: true, y })` is light with no fixture, from somewhere you cannot see), `addWater` where there
  is water. Mark a light the place depends on `stay: true`, or a power cut may take it. On the baths, an archetype carved out of solid draws on a `Plan` and finishes with
  `ensure` (prune, reconnect stray doorways) and `build` (cells, then `seal`). In the sports centre it also needs a weight in `ROOMS` (the one that counts) and
  its reach in `UNDER` (and `OVER`), and furniture goes in once every doorway is where it will be (`stand` keeps clear of them).
- **Prop**: a recipe in the `craft-*.js` of its level, to the standard and with the kit of [models.md](models.md). It is asked for by its name like any model.
- **Something left behind** (offices, baths, mall): a prop, and a line in `officeTraces`, `bathers` or `shopThings` (traces.js) that puts it down with `mark`, `hang` or `put`. If it should give when walked into, an entry in `GIVES`; if it hums, `PIECES` in places.js.
- **Staircase in the offices**: a kind in `KINDS` (stairs.js), drawn on a `Sheet` from its doorway to the sheet's edge, and a weight in `choice` for the climbs it suits.
- **Big room in the mall**: a plan in `ROOMS` (mall-rooms.js), registered in arch-mall.js with `shops(c, r, { ...round, room })`. Put walls that reach the
  edge of the zone within 18 cells of a corner (`place`), return false if that fails, push the room as a leaf with `build`, and `split` the rest.
- **Level**: an entry in each of four tables, all in the order of the levels' numbers, each saying at its top what can be in it: `LEVELS` (worldgen.js: rules,
  archetypes, light, `fit`, exit, start, what may happen there), `SURFACES` (textures.js: what is painted, how rough, what reflects, what it sounds like underfoot), `LOOK`
  (materials.js: fog, tint, exposure) and `SOUND` (ambience.js: reverb, what is always there, what happens far off). Its way out is an object in exits.js. Then put its number where
  it belongs in `ORDER`; the last one there calls `finish()`, and a level that is not in it is only reached by `?level=`. Give it the next free number and never renumber the
  others. Code asks for a property (`cfg.water`, `fit.litter`), never for a number; only the world shader has `uLevel` for a few finishes of one level (materials.js).
- **Climbable wall**: set the `hold` bit of the side in the open cells in front of it (see [walkability.md](walkability.md) for what makes it one
  the model counts on), on a level with `climbs`, and give the cells the climbing panel (white) as their wall finish.
- **Ladder** (the baths): `c.hold[i] |= 1 << side` in two cells in front of the wall, side by side, the first even; they need a landing two cells deep over them. **Water over an edge**: push a sill onto `c.falls`.
- **Something new in the climbing gym**: a piece in `gympieces.js`, or a rule for its halls in `rock.js` (see [world-model.md](world-model.md)); faces, holds, light and
  collisions follow by themselves. Then run the generator test (falls, doorways, floors) and the climbing test on several seeds.
- **Balls**: `c.pour(x0, z0, x1, z1, y)`, or set `c.bal` beside `F`, on a level with `balls`; nothing else (the sheet, the light, the wading and the creature follow). A
  way out of a pit is any floor at most `CLIMB` over them. A mix of colours is a row of `SETS` in balls.js (and a weight in `_makeZone`).
- **Slide**: `slide(c, r, x, y, z, dx, dz, end, ok, o)` in arch-play.js finds a line from a mouth (a hole 2 cells wide and 1.3 m high in a wall one cell thick) down to height `end`.
  It must let go of you over something, 2.5 m on from its end as well. It never counts as a way through.
- **Escalator**: cells for the steps, with their sides a metre higher; then a piece `cell` on each side cell (draws it as a bare step), `escalator` for every five steps (its deck, pane and handrail; `h` 0.75, `y` 0.75 under the third step, front so that +x is up) and `newel` where it begins. `dim` on a prop scales its light.
- **Lamp over a hole**: a lamp is made as strong as its height over the lowest floor under it asks (`_lights` in worldgen.js), by the square. Over a pit in the same room that is a glare: turn `E` down by as much (the sun in arch-garden.js does).
- **Belt**: `belt(P, way, v, o)` in airport-kit.js on a level with `belts`; the corners of its way in cells, the last one where the next belt begins. Leave a floor beside it, and never let it be the only way. Rules in [world-model.md](world-model.md).
- **Room in the airport's terminal**: an entry in `ROOMS` (terminal-rooms.js): how likely it is for its size (`fits`) and what it is (`build(P, r, q)`; P is seen from its corridor). `hollow` takes it out of the solid, `front` and `ways` open it, `stand` puts things down, clear of what those reserve. Give it more than one way in where it can: whoever is run after must have somewhere to run (`loops` cuts a door where there is a long way round, but only through solid wall with clear floor on both sides). In a corridor: `furnish` (arch-terminal.js); on a wall: `stretch` (terminal-walls.js).
- **Something in the metro**: a room behind a door is a kind in `service`, what is on its walls a line in `walls` (arch-metro.js), another shape of station a `kind` in metro-plan.js with its platforms and tracks as numbers. After changing a plan, draw it before building it, and see how far it is to walk (`walkOut`, airport-way.js).
- **Tree**: `plant` in growth.js, after the lamps; a new shape is a `form` there. **Classroom**: a kind in `classroom` (arch-school.js), its furniture put down with `stand(name, p, q)`: p along the wall the board is on, q away from it. `mend` clears up afterwards.
- **Something loose** (a ball, a balloon): `toy` in arch-play.js, a kind in toys.js.
- **Hold**: a kind in `holds.js` (`SHAPE`, a case in `shapePoint`, `KINDS`).
- **Surface**: paint a free layer in `textures.js` (up to `NL` = 24) and give it its place in the level's entry in
  `SURFACES`: `scale`, `rough`, `polished` if it reflects, `underfoot` if it should not sound `hard`.
- **Room with a sound of its own**: a voice in `VOICES` (roomtone.js) with its `LEVEL` and `SEND`, and where it is in the level's finder (`hears` in worldgen.js, the function in places.js); a piece of furniture that marks the spot goes in `PIECES` and `KIND`.
- **Happening**: a method of `Happenings` of that name and the name in `happens` of its levels (worldgen.js). It gets `env`, returns null if there is no place for it here, or else a function called every frame
  that returns true when it is over. It may use the light (`this.out`), one sound that goes on (`this.sound`, a voice with a `REACH`) and `this.say` (a case in `RoomTone.event`). Read its rules in [levels.md](levels.md) first.
