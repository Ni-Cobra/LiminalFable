# World model

The one idea to understand before touching the generator: cells, storeys, blocks, zones, portals,
keep, exits, open and planned levels, per-cell data. Part of the agent docs; start at
[AGENTS.md](../AGENTS.md).

The world is an infinite field of **0.5 m cells**. Each cell has a floor `F` and a ceiling
`C`; matter is everything outside `[F, C]`. A solid cell is `F = C = SOLID (1e4)`. Walls, stairs
(0.2 m rise per cell), pits, windows (`F = base+1, C = base+2`), door headers (low `C`), pools
and light wells (raised `C`) are all just F/C patterns. The mesher draws a wall strip wherever
two neighbours' open space does not cover a cell's own, so any pattern renders consistently.

On levels with `layers` a cell may have **more open intervals above the first**, up to `layers` (at most 4) in
all: `decks` is a list, from the bottom up, of `{ F, C, fm, wm, cm, emi, emc, hold }` like the
first's own arrays, `SOLID` where a cell has no such space. A slab (`SLAB` 0.4 m) between two of them is a gallery, a bridge,
the roof of a tunnel, the floor of a loft. Go through `floorOf` / `ceilOf` / `storeyAt` / `openTo` (genlib.js) rather than the arrays. To draw them:
`c.column(x, z, spaces)` sets all of a cell's spaces at once (the sports centre), `c.deck(x, z, f2, c2)` adds a second one,
`c.single(x, z, f, c)` resets a cell to one, and `setSolid` clears them all. (`c.F2`, `c.C2` and so on are the second space under its old name, for the estate.) Lights take `up`: which
space they hang in. A cell's storey is
chosen by the player's height, so keep storeys at least `BODY` (1.75 m) tall.
The light baker treats the intervals as separate spaces that are lit and
diffused together only where they overlap in height.

**Vertical generation** (the sports centre). Inside a zone an archetype stacks spaces in its cells, and a level may say how high
each zone stands (`base`): up to `CLIMB_OVER` (1.61 m) the portal between two zones is a stair as everywhere else, and past that, on a
level with `climbs`, a wall to climb (`climbPortal`).

**Sections** (the offices; `stairs.js`). Level 0 stands on large flat pieces of ground, about 4.5 blocks across, each at a height of its own
(`sectionBase`: the nearest of a scatter of points, and a height for it out of `HEIGHTS`, up to two storeys, 6.4 m, between any two; about three in ten are at 0, so many
neighbours are level with each other, and about three block edges between zones in ten are not). A level with `stairs` hands those edges to it:

- One of the two zones **holds the stairs** (`hostOf`). The doorway is at the floor of the *other* one, which has nothing but a door in its wall; the whole climb is inside the
  host, up out of its floor or down into it (there is never anything over or under a room here, so either is free). The start and the way out never hold any
  (but where two ways out are side by side one has to, on its W or N side, clear of the pit).
- `planOf(world, zd)` lays out **all the stairs a zone holds at once**: each a `Sheet` of cells of some kind (`KINDS`: `along` the wall, `across` from it, `passage` between two
  walls and far too long or past where it is going and back, `grand`, `twin`, `well`), put somewhere along its block edge. They keep two cells from one another and off the
  three cells along the zone's other sides. If eight goes at it fail, every side gets a small stairwell, laid out like a pinwheel, where there is always room.
- Each has a ring of plain floor three cells wide round it (keep), so whatever the archetype had there still joins up. An archetype that puts something big in the middle asks
  `c.reach` (per side W E N S, how many cells in are taken).
- `viewOf` cuts a **view** into what is left of the edge, if there is over a metre between the two: windows, a parapet or a bare edge you can drop off (the way back is the
  staircase on the same edge). A hall (`OPEN`) below is made as high as whoever looks in; out of anything else a hall 3 to 7 m deep is cut along the wall.
- Portals on such an edge carry `level` (the height of the doorway's floor), `stair`, `held` (is it this zone that holds it) and `view`. All of it is a pure function of the two zones'
  properties, never of what is generated in them.

**Ground that bends** (`relief.js`). Most heights in a room are cells side by side, and sharp: steps, terraces, platforms. Where the relief is meant to be ground (level 0's `hills`, and the half of its
`terrace`s whose treads are all as narrow as a stair's; the dunes of a stadium; the lawns and the hollows in the groves of level 5; the estate's green), the archetype calls `relief(c, which cells, their heights before rounding)`
once the ground is there and before anything is put on it. The last thing done to a zone is `settle`: every cell of it that still is what it was gets the heights of its four corners (`G`, 4 numbers a cell, and `soft`, which cells),
each the average of what lies within 2.6 cells of that corner; or, where a level floor meets it there (a doorway, the pad under a piece of furniture, a path), the height of that. So cells side by side share their corners, a zone
is one closed sheet, and it is a pure function of the zone.

- `groundOf(cells, i, x, z)` is the height at a point, for everybody: the walker, the feet, the glide of the picture, `roomAt` (loose things, toys), the creature's feet, the lines painted on it.
- Its F is the middle of its four corners. Whatever goes by whole cells (the walkability model, routes, the baked light, haze) uses that, and is 10 to 20 cm out at most.
- The mesher draws the corners, a riser only where two edges do not meet, walls down to the slope with their skirting along it, and gives the floor more light on the side towards the lamps and less behind it (`lean`).
- Whoever adds an archetype with ground in it: `relief` before the furniture; furniture asks for level cells as anywhere, and gets a pad. Ceilings that follow the ground stay in steps.

`test/ground.test.mjs` holds all this. Meshing such a block takes no longer than it did (fewer risers), making the zone about 3 ms a block more.

**A roof that is not flat** (`stadium-roof.js`; `c.roof`). Ceilings are cells, each with one height. Over a stadium the archetype plans a roof instead (`planRoof`: its kind and its measures, by hash), and `roofAt` says how high it is at any point. The last thing done
to such a zone is to bring the ceiling of every cell down to that (worldgen.js), so whatever goes by cells, light, haze, echo, the creature, agrees with it. The mesher draws no ceiling for a cell that ends at the roof and no step between two of them, and lets the walls go on
0.9 m behind it; the roof is a mesh of its own, squares of 3 m whose corners lie on the grid of the blocks, so blocks meet exactly (`roofSkin`), and its girders, purlins, ducts, ribs and galleries are parts of the block they are over (`roofParts`, through `fitOut`).
A lamp under it is a light with `hung` (its height); it shines on the floor as a ceiling panel would, and the fixture is one of those parts. None of it leaves the open cells of its zone, so nothing need be reported to seen.js. Nothing of it comes lower than the doorways, or stands in front of one (`shy`), and nobody can get up to it.

**Floors.** On top of that, whole plans of zones lie over one another. `world.floor(L)` is a `World` of its own (own hash, so own
zones, portals and exits) with every height lifted by `L * FLOOR` (48 m); floor 0 is the world itself, where you start. Floor L
owns the heights from 48L − 18 (`FLOOR_LOW`) to 48L + 30, and no room may leave them (`sportsBounds`). So anything that asks for a cell must
say at what height: `chunks.cell(gx, gz, y)`. Heights from 5000 up count as solid, which ends the floors about 100 up and 100 down.

**The gym** (`rock.js`, `gympieces.js`). The climbing gym is not made of cells of half a metre. It is a building, as climbing halls are, designed and then never finished, and it is made of two things:

- **The shell**: cubes of 3 m, each air or solid. Halls 24 m across at most and 6 to 18 m high lie in layers, three to a floor (`LOW`), each hall over its own block (`hall`: a function of the block and the layer). What is
  between one and the next is an `edge`: nothing (they are one hall), or one to three cubes of wall with an opening. `level` moves whole parts of the gym a cube up or down, and keeps the lowest layer under the doorways into the rooms and the
  next one over them. In the ceiling of every hall there is a `well` up into the next, never in the same quarter twice running; in open parts it is now and then all of the ceiling but a gallery round it (`tall`), and part of a floor may
  be a cube higher (`step`). Piers stand at every other corner of the blocks. How open it is, how high it stands and how it is lit change slowly from place to place.
- **The pieces**: what has been built into a hall. Each is convex, its planes at any angle: climbing walls of a few large facets, which go by the wall they stand on and not by the hall, so that one wall runs on through several (`WAYS`: it leans, juts, is
  pleated, has a roof at the height of a man, comes out over seven metres of the hall, or lies back); walls across corners, boulders, towers, terraces, ramps, walls that stand by themselves (`stem`), the platforms before the doorways, mats, plywood volumes.

A surface is a face of the one or the other **less whatever a piece covers of it** (`less`). So no two faces ever lie in one place, and where two run together there is a clean line. A face comes cut up by the cubes of the lattice (`rock.faces(i, j, k)`), and
the mesher, the body, the hands and the feet all use those same faces. There is one `Rock` for all floors; the rooms are boxes taken out of it (`rock.box(bi, bj, L)`), open only at their doorways (`rock.mouths(bi, bj, L)`), each with a platform in front of it.

- **A way from anywhere to anywhere** comes of the shell alone: every hall has an opening into those beside it and a well into the one over it. So a piece may never fill either. And so that nobody has to hang from a ceiling to get into one, a climbing wall goes straight up through every well, from
  the floor to the edge of the next (`stem`; in a `tall` hall from terrace to terrace), and another up to the platform before each doorway. What would stand in front of a doorway is taken away again (`inWay`), with all that belongs to it.
- **No long way to fall**: under one half of a well hangs a terrace, over the other half another; in a `tall` hall four of them go round, each higher than the last, the third level with the gallery. In 99 places of 100 there is no more than 21 m of air between a ceiling and the floor under it (`checkRock` looks).
- A face is level enough to walk on (`WALK_NY`) or it can be climbed (`held`). There is no third kind.
- A new piece: `solid` (its planes, and what each is covered with) in gympieces.js, within the block of its hall, a few millimetres into what it stands against (`IN`). A plane marked as a seam is one behind which there is more of the same thing. The cutting, the light, the
  holds and the collision need not know of it.
- `cfg.finish` (`rockFinish` in arch-sports.js) says what a face is covered with, by what it is part of and by numbers that are the same all over a part of the gym (`style`): so each part has its own colours. A painted panel is the finish PANEL and one of `PAINTS`, which
  the shader reads from `aInfo.w` (−10000 less its number).
- `rockmesh.js` lights and meshes it by cubes of 24 m, which `chunks.js` streams in all three directions: cubes within 94 m, the rooms of other floors
  within 72 m (of one they are nearly on, as far as of their own), dropped 14 m further out. The light comes from floodlights that hang from steel girders under the ceilings (`girders`), and rays to them go through the shell and the pieces exactly.
- Every cube asks for the light and the lamps of the cubes round it, so most of the time goes into what neighbours share. The
  caches (`Cache` in rock.js) must hold all that everything within 94 m needs at once: smaller ones still give the right answer, many times slower.
- `air.js` gives the open air of the gym and the rooms as cells with many spaces (up to `STOREYS`, 12), to the nearest half metre, for the creature and its
  routes. For the faces themselves ask `rock.js`.

Hierarchy: **block** (48 cells, 24 m) → **zone** (1×1, 2×1, 1×2 or 2×2 blocks) → **archetype**.

- Zone properties (`_makeZone`) are a cheap pure function: archetype, base level (noise, or the level's
  own `base`; multiples of 0.2 m), ceiling height, palette, light mood. Neighbours read them without
  generating each other.
- On the baths heights come in **sections** (`sectionBase`, sections.js): the nearest of a lattice of shaken-up points, 4.4 blocks apart (as on level 0: `sectionHeight`, stairs.js), over a wavering
  distance, gives the zone its height, one of nine from −5.2 to 5.2 m, 0 the commonest. The zones round an exit and round the start stand level with it.
  `junction(world, bi, bj, side)` says what joins two of different height (null: an ordinary doorway); both neighbours ask it, and each `carve`s its own side.
- **Portals** are a pure function of a block edge (`portal(bi, bj, side)`). Wall ownership: a
  zone owns the walls on its local column 0 and row 0 (its W and N sides); E and S walls belong
  to the neighbours. The owner carves the door and, if levels differ, a stair vestibule running
  inward (on level 0 the stairs are laid out by `stairs.js` instead, see Sections). Portal spans start at ≥ 16 cells along the edge so vestibules never collide.
- The **keep mask** reserves vestibules and mouths. Archetypes may write anywhere; keep cells are
  reset to flat base floor afterwards, in the zone's palette. (On the playground and in the sports centre's rooms
  `threshold.js` then gives them back the finish the archetype had there, or the nearest one: `noted` round `gen`, `dress` as
  the level's `post`. In the sports centre only walls and ceiling: what lies at a door is a mat.) Anything an archetype builds must be reachable from keep.
- Cells `[18, 44)²` of a single-block zone are always keep-free — exits live there (not in the
  sports centre, whose exit house stands in the middle of a 4×4 zone, nor on the estate, whose exits and start are in a
  courtyard's middle blocks; its exit house plans itself from `groupSides`).
- **Under other floors** (`drift`, the mall's): the way out's escalator goes on below the end of its hallway, under whatever zone is next, which
  is not told. `escalator.js` is a line of cells (four wide) as a pure function; `buildChunk` puts a space *under* the cells it passes, in the
  collision data alone (bottom first, as ever, so the floor above becomes a deck), opens the walls at its mouth, and draws it with quads of its
  own, which `pierce` the solid cells for `seen.js`. Nothing in the generator or the walkability test knows of it.
- **Exits**: one per 4×4-block region (`exitBlock`, `RG`; 8×8 in the sports centre, `rg`, on every floor), except that regions whose exit would lie
  within 5.6 blocks of the start have none (`START_CLEAR`; `exitBlock` / `exitInfo` return null
  there, so scan `world.look` regions around a point, as `nearestExit` does). The start is a block whose
  nearest remaining exit is 5.6–6.8 blocks (about 135–165 m; a level's own: `away`) away (`_pickStart`).
  The offices (`away: [4.4, 5]`, `thicken: [8, 14]`) have theirs about 112 m off, and more of them the
  further one goes: their regions are a quarter the size (`rg` 2), most of them empty, and a square of
  4×4 blocks holds one exit near the start, two from 8 blocks (192 m) off it, and four from 14
  (336 m) (`_thickened`; a pure function of the seed, the coordinates and the start). The exit block and the start block are
  forced to be 1×1 zones (the sports centre's exit is 4×4: `exitSize`) with dedicated archetypes (`pitroom`/`descent`/`escalator`/`final`/`home` and
  `maze`/`startpool`/`hallway`/`stadium`/`wake`). `exitSpot` / `exitInfo` are pure, so the main thread
  knows exit positions without generating, and `World.exitProgress(exit, x, y, z)` says how far
  through the exit a body is (fade amount, white or black, done) so `main.js` has no per-level
  exit code (each kind of exit is an object in exits.js).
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
  `post` (`mallPost`) refinishes the doorways the generic carve cut. A big room (`mall-rooms.js`) is a leaf among
  the shops of `shops`, with a `style`, a `build` run once the doors are cut, and `part`, which says behind which
  of its walls there may be a door (and keeps each stretch apart). `mallPortal` puts the doorways of such a zone
  in the middle of each edge, so its long walls can end near the corners. Only the atrium has anything
  over the first floor (`layers`).

Per-cell data besides F/C: `fm/wm/cm` (texture layer for floor/wall/ceiling — wall faces use the
layer of the *open cell that sees them*, so each room paints its own side), `wat` (water level),
`emi/emc` (light panel emission, colour index, flags 64 = on the floor, 128 = flickers),
`dd` (fake-door faces), `hold` (which of its walls have holds to climb by, or a ladder: a bit per side). Texture layer numbers are shared by convention across levels
(`LAYER` in genlib; 5 plaster, 8 door, 9 dark, 10 special, 11 sky, 15 light panel); the rest are
per level (see `SURFACES` in textures.js). The sports centre uses all 24 too (its numbers are at the top of arch-sports.js). The estate uses all 24 (20–23 are the ranges' wallpaper,
bathroom tile, kitchen lino and concrete) and paints 9 as pebbledash, since it has no use for the
dark layer.


## Going from level to level

A fall from one level to the next is one fall, so nobody may have to wait in the dark. The next level is made while this one is still being
played (`ahead.js`): within `SOON` (80 m) of a way out, by one worker that is given nothing new while a block of this level is missing, first the
3×3 blocks round the start, then the surfaces a layer at a time, then two blocks further. Each mesh and each painted layer goes to the GPU by itself, one a
frame (`Ahead.show` draws a triangle of it into a target nobody sees). Further than `LATER` (120 m) from any way out it is all let go of again.
On the way out (as soon as the picture darkens) everything there is works on it.

`loadLevel` is only the change: it takes over what is ready. If that is not all there yet (fast-forward, the arrow keys, a very quick jump), the level left behind stays
in place, still, behind black or white, and the sound of the way down goes on (`passage`, `onTheWay`): a wait is distance, never a frozen frame. (Paused on the way, it stops like everything else, and they get there when it goes on.) The level is taken up
from there (`arrive`): the fall from the offices comes out of the shaft over the pool at the speed it had, and from the playground to the airport there is no dark at all (below).
The tape after a catch is loaded while its card is on the screen, with the surfaces that are there already. All shaders are compiled at boot.

**One slide, two levels** (arrival.js). The slide at the end of the playground and the one that comes down into the airport have the same bore, slope, bends, joints, colour and light (`COIL`; `own`: where nothing but its own light is on it), and repeat every 18 m (`ROUND`).
So whoever is in the one is moved to where it is just the same in the other (`Slide.hop`: the body and all it is doing are turned and moved with it, to within a tenth of a millimetre), and nothing is loaded anew: no fade, no cut (`ride` in main.js).
Until the airport is there the playground's slide has no end: they are moved up it again in the same way. What a level does to the picture as a whole (`grading`) goes over in a second. Falling down beside it, or skipping on, one begins on the last 13 m of it, out of the dark.

Whatever is added to a level must keep to this: no new work on the main thread when a level begins, and new materials go in the list at the end of main.js that is compiled at boot.

## Furniture and loose objects

The light bake and collision keep the raised cells of each floor-standing piece.
For drawing, `fitOut` uncovers the original floor on both sides of a block seam.
Only the block containing the centre emits the model. The same rule applies to
objects resting on the furniture, even if they sit in the neighbouring block.

`props.js` composes the rotation of a whole object with each part's local yaw and
pitch. Each instance carries a centre, size, unit quaternion (xyzw), colour and
finish, baked light and incident light, in that order. The shader uses the same
rotation for the chamfered positions and normals.

Radios, push-button phones, fans, flasks and suitcases can stand upright on
furniture. Some objects in the mall, sports centre and estate sink into the floor or
a solid wall. These are visual details with no collision cells. The rotated bounds limit the
exposed part to 15 cm above the floor or out from the wall, and 59 cm below a ceiling
over 2.94 m high. An upright flask by the skirting stays close to the wall.
Not in the offices nor the sports centre (`fit.meant`): props that look real and are half in a wall read as a mistake,
so nothing there is in a wall or a ceiling, and the one thing in a floor is plainly meant, a chair
down to its seat in the carpet, seldom.
The sports centre has things lying about (`lost` and `stuck` in details.js, `fit.litter`: how many): balls, plates, shoes, bats and cones on the floor,
javelins standing in grass, sand or clay (`fit.turf`), hoops on walls.

A `piece` marked `open` (a goal) is solid only in the cells it raises: you can walk about in the rest of it.

## Balls, slides and loose things

A level with `balls` has one more height per cell, `bal`: how high balls lie on its first floor (`NOWATER`: none). It is to balls what `wat` is to water, and
everything that asks for one asks for the other: collision, `stances`, the creature, the light (a pit is lit at its surface). They are never cells or
geometry. Every ball in the world has three whole numbers, and `site` (heap.js) says from those where it lies and what colour it is; the same function in GLSL
(balls.js) lets a flat sheet over the pit find, for every pixel, the ball its ray meets, down to two layers, and blend into the mean colour with distance.
Within `REACH` (1.5 m) of the body the sheet leaves them out and `Heap` has them, at the same places, as up to 3600 real ones that collide with the body, the lens and
one another and go home on springs that are stiff at the edge, so there is no seam. They are what a pit costs: squares with a ball traced in each, five to ten behind one another
in every pixel. So `BallPit.sort` hands them over nearest first, and `oneBall` promises never to bring a depth nearer (`EXT_conservative_depth`), which lets the GPU skip the hidden ones;
where there is no such extension they are only slower. With the eyes under them everything within half a metre of the lens is real as well.

A zone's `slides` are lines of points `SEG` (0.3 m) apart along the bottom of a trough, with a radius, a colour and whether it is a tube. `slidemesh.js` sweeps them in the worker (`aIncident` holds which way the plastic faces, so that they are shaded round), each
block its own stretch; the block a slide begins in sends the line along (`slides`) for the body (`slide.js`) and the creature (`pipes.js`).

`toys` is a list of loose things (x, y, z, kind, colour): balls that got out, balloons against the ceiling or on the floor. `toys.js` keeps and moves them on the main thread.

Kinds 3 and 4 of `toys` are the pins and balls of the bowling alleys: `skittles.js` has those.

`places` is a list of what could make a sound (kind, x, y, z, yaw; places.js), found among the pieces of furniture, the shut doors and the parts the block is drawn from.

## Trees, hedges, sand, and what is painted by the vertex

`c.grown` (growth.js) is a list of what is neither cells nor furniture: `tree`, `hedges` (one entry has every raised cell floored with `LEAF` trimmed), `sand`, and `sheet` (a painting, which is the painted wall itself on a piece
of paper, or a blackboard: a grid of vertices in greys). `meshGrown` makes triangles of them in the mesh of their block, with their light in the vertices: no draw call, no transparency, no `discard`. A tree is some 600 to 1000 of them: a bent
trunk, a few lumps of 80, less what is inside another lump, and sprays of leaves, four corners each, that stand off the lumps and make its outline. A lump and its sprays belong to the block its middle is in, and how far they hang over its edges goes with `reach`; none of it needs `pierce`, as nothing of it shows in a cell that is solid. What is over the ceiling (`top`) is pressed flat against it.
`shade` darkens the floor under a crown; no lamp looks through one.

`plant(c, r, x, z, o)` puts a tree in a cell: it wants level ground round it (`near`, cells), raises the cell (a `trunk`, a piece of furniture that is not drawn) so that it is solid and throws a shadow, and takes away the lamps that would be in its leaves. So lamps go in first.
Plant nothing closer to a wall of the zone than its leaves are wide.

## Built by the piece

A cell is half a metre, and a post, a rail or a kerb is not. On level 5 what a body meets and what is seen are therefore two things (softplay.js, arch-frame.js):

- **`c.built`** is a list of pieces in metres of the world: tubes, boxes with soft edges (`pad`), panels with a round hole, half-round kerbs, discs, foam in a corner. `meshBuilt` makes triangles of them in the mesh of the block their middle is in, lit by the cells round them (only by a space they are in or
  stand on), and how far they hang over its edge goes with `reach`. Each vertex says which way it faces (`aIncident`, as on the slides, so that they are round), and `aInfo.w` (under -10000.5) has the colour of the skin, five bits to each of the three, by which the shader multiplies a white picture.
- **`c.seem(x, z, spaces)`**: the cell is solid to a body, but light, sight and the mesher take it for these spaces: a post you see past, a net. `buildChunk` lights and draws it like that and hands on the cells as they are met. What can be seen through although it is solid goes along as `veil`, and the
  creature's line of sight asks it (`through`, genlib.js): behind a net it is in full view, and knows it.
- **`c.hush(x, z, y, bed)`**: none of the faces of the cell are drawn but the hall's ceiling, as all of it is built (`bed`: its ground is drawn all the same). y is how high the ground is there, for the walls of a pit dug beside it. Whoever hushes a cell has to build all that can be seen of it, undersides included: what is left out is a hole into nothing.
- What is seen stays inside its cells, or no more than a hand outside of them, so that nobody walks on air or through foam.
- **Everything built is in the index twice**, in full and plain (four sides to a tube, no soft edges): first the full, then the rest of the block, then the plain, so that `near` or `far` (chunks.js) draws either of them with the rest in one call. Further than 13 m from a block, and in mirrors, it is the plain one.
- No two faces may lie in one place: where two pieces meet, one stops short, or leaves out that face (`hide`). `test/lib/coplanar.mjs` finds those that do.
- `coping` goes round whatever is dug, along the edges of the cells, so pits are square to the grid. A round thing (an island) covers the corners of its cells.

The five padded walls of the level are one white picture dyed by the shader (`dye` in materials.js). The four places that leaves in the texture array have the skins of what is built (`VINYL`, `QUILT`, `STEEL`) and the blockwork its bare walls are made of (17, for plaster on a wall).
The painted hills (11) come round every four metres; the shader lets them rise and fall over the length of the wall, and leaves most of the clouds out.

## What gives when it is walked into

`GIVES` in props.js names the props that move when somebody walks into them, and how: ROLL (castors: chair, rack, roll cage, cart, case), TIP (over, and then it rolls or lies: basket, cone, bottle,
flask, hurdle, a weight plate), SKID (kicked: shoes, bats, dumb-bells, sheets of paper), SHOVE (as far as it is pushed: cartons, foam shapes, the school's small chairs), BALL, and SWAY (where it stands: rockers, posts with ropes; or from what it hangs from, `hang`: the seat of a swing, which has no cells). To
make another prop give, add it there; if it is not a `piece`, wrap its `model` or `loose` call in `gives` (details.js), or put it down with `standing`.

- The worker marks them (`gives`: HEAD numbers each; `giving`: which instances of which batch; `given`: what those look like). On the main thread loose.js does the rest. Until touched, a thing is
  nothing but instances in its block's batches and, if it is furniture, solid cells.
- Touched, its instances are written over with nothing, **its cells are floor from then on**, and it is one of at most `MOST` (12) that are awake: moved on the CPU, drawn out of three small batches. It sleeps within seconds, and is written back
  into its block's batch where it is now. (A crafted prop is one instance: it is only told where it is, `whole` in loose.js, and crafted-view.js draws it there.) So nothing costs anything while it does not move, and it stays where it went until its block goes.
- A thing never goes where it does not fit (`fits`): not into walls, not onto steps, not over an edge if it is big. It is never solid to anybody: what cannot give way is walked through, a little slower
  (`Player.bump`), and a body is never lifted or pushed. So nothing here can block a way or make a trap, and the generator's test need not know of it.
- **On furniture** (`on`): a mug, a telephone, a flask on a desk or a table (`atop` in details.js). What somebody meets is the desk: a third of the knock goes into the thing, once a second at most, and it slides or goes over, and in the end off
  the edge. The desk keeps its cells.
- **What floats** (`floats`: the baths' floats) takes water for a floor: kicked in it lies on it, and swimmers push it along.
- The creature shoves things aside the same way.
- Nothing flies (`TOP`), nothing is worth doing twice, and each has its own noise (`KNOCKS` in roomtone.js).

## What is left

`furnish` (worldgen.js) runs last of all over a zone: `officeTraces`, `bathers` and `shopThings` (traces.js), and after each of them the ordinary things of extras.js ([levels.md](levels.md), The same rooms, not the same), put a few things into the plainest rooms: what has been taken out of them, or what somebody left. Three ways, all of them in `Room`:

- `mark` and `hang`: drawn, and nothing else (a piece with no `floor`). Patches in a carpet and on a wall have the finish TRACE (27, drawn with the glass): a little of one colour, soft at its edge, so that the pattern under it goes on.
  A `mark` whose name is in `GIVES` gives when it is walked into.
- `put`: solid. Two cells clear of anything all round it, but for its back to a wall, on one level, never in a vestibule: so it can never be in the way, and nothing need be checked again.
- A lamp for it goes in `c.pending` (`c.light`): the lamps are only counted after this.

## Districts, and rooms that lie any way round

The airport's zones are whole districts of up to 3 x 3 blocks (`plan` in `LEVELS`, airport-plan.js), so what is in one is laid out without the grid of blocks showing: first as rectangles
(terminal-plan.js) or as ways over a lattice (metro-plan.js), pure numbers that can be drawn and measured without a cell, then as cells. The numbers are kept (`world.airport`).

- **`Part`** (part.js) is a rectangle of a zone as seen by somebody who stands at its front: `u` along it, `v` into it. It answers to the names of `Ctx`, and turns and mirrors everything that goes through it, so a room is written once.
  Its cells are the zone's own. A thing with a head and a tail (an escalator, a stair's rail) goes in by `pieceAlong` or `climbing`, as a mirror would turn it round.
- **`begin`** in `LEVELS`: a level may say itself where the start is. The airport's (`airportStart`, airport-way.js) is the first place, going out from the middle of the world, from which the nearest way out is 200 to 270 m to walk by the plans, and at least two descents.
  Walked, that came out at 190 to 370 m on sixty seeds, 255 m in the middle.
- Where a corridor of the metro goes over a tunnel its cells have two spaces, over a train three (`lay2`, `spaceAt`, `standAt`, `lampAt` in airport-kit.js).
- `tidy` (tidy.js), last of all, looks for floor that furniture has shut in, somewhere to jump into and not out of, and takes a piece away.

## Belts

A level with `belts` has things that run (`belts.js`): moving walkways, baggage belts, carousels. A zone's `belts` are lines of points `DS` (0.25 m) apart along the middle of a
surface, with half a width, a speed (`v`, never negative: turn the line round instead), and `loop`. `belt(P, way, v, o)` in airport-kit.js makes one through corners it rounds itself; `lay`, last of all (`post`), puts
it on the cells: it raises those under it (`plinth`: the mesher draws the floor as it was and the belt by itself), or hangs a deck where there is room to walk beneath (`BED`), and where there is a wall or a
box in the way it cuts a hole `MOUTH` (1 m) high, with strips of rubber (`flaps`) at both ends and `shut` in the cells behind them (nothing sees through those). A walkway lies flush, between rails.

- A belt that goes from one zone into the next is two belts whose ends meet: both zones work out where from the same pure function. `g0` is how far along the whole line a belt begins, so that a case on it goes on into the next.
- It is a step high (`HIGH`) and slower than a walk, so it is never in the way; lying in a hole somebody can shove themselves along faster than any of them runs. **No way through may depend on going against one**, nor on going
  with one: a portal is never a belt. `gen.test.mjs` checks both, and that nothing stops one up.
- Nothing about it moves but the picture on it: how fast a face runs is in `aInfo.w` (`RUNS`, beltmesh.js), and the shader runs its texture past. What lies on it (`every`, `kind`) is worked out from the clock alone (`cargo.js`), and pushes past you.
- Each block brings all belts that come over it, whole (`c.belts`): `onBelt` finds where on one somebody is.

## A roof that is not there

What has no other ceiling in the airport ends in a lid 16 m up of the layer SKY, and the world shader does not draw it: `roof` (airport-roof.js) follows the eye's ray through it to planes further off
(the skin of a roof, its lamps, two layers of trusses) and draws what is there, with the size, the parallax and the haze it would have, and over every wall that stops short of the lid it goes on. Lines are smoothed by how wide a pixel is at that distance, never by derivatives, which jump
at the edges of a pattern. How bright all of it is hangs on one number (`uRoof`: 1, and 0 while the breakers are out in a chase). The light under it is `ghost` lamps marked `high` (`skylight` in airport-kit.js; they fall off with their height, so there are no pools of it on the floor).
A level may have another haze below (`below` in `LOOK`; `air` in main.js).

## Climbing holds and painted lines

`holds.js` decides what is bolted to a climbing wall. In the rooms it goes tile by tile (0.5 m): routes of one colour that wander up it, mostly of one
kind of hold out of seven, now and then a plywood volume. How thick they are goes by a noise (`set`): clusters, routes that thin out, bare panel, about 3 to a square metre on average,
from half a one to six. One tile of every four always has one.
In the gym `faceHolds` sets routes as a setter does: a wall is divided into lines 1.3 to 2.1 m wide (by its `seed` and `ax`, so they go on from one facet to the next), and up most of them goes one route from the floor to the top, one colour, one kind of
hold, a reach from each to the next, left and right by turns. A hold is bolted on half as large again as its shape says (`LARGE`), in a strong colour, with chalk on its face and a shade of its own (materials.js): a route is told by its colour from the floor. One line in seven is empty, and so are whole parts of the gym; there all there is is a chip or a crimp to every square of 1.45 m, so that there is one within reach of anywhere. That comes to
about 0.6 a square metre, a quarter of what it was, and it is most of what the gym used to cost to draw.
None is ever on a floor, landing or slope you can stand on, nor on the steel of a ceiling or the edge of a deck (faces with no `set`), none hangs over the edge of its face, and slabs up to 52°, which look like floor from above, have none either: palms and shoes do for them. `fitOut` draws them (`bolt`) where the walls' `hold` bits are set, as one instanced
batch whose vertex shader picks the shape from a data texture (`holdDie`, `uShapes`), coarser further off. Balls are another batch. Each hold has its full shape
within 3.5 m (`CLOSE` in materials.js), then 40 triangles, then 12, then a pyramid of 4.
Archetypes record painted lines as strokes in `marks` (`stroke`, `arc`, `scribble` in arch-sports.js); the mesher lays each just over the floor
and leaves out any that would hang over an edge.

## Water surface

The cell's `wat` stays the reference for collision, submersion, navigation, reflections and
the exit. `water.js` follows the player with a 12 m square patch of the active waterline.
Its 144×144 samples advance at 60 Hz with a damped wave equation. Ripples reflect at
dry cells and different waterlines. The outer margin absorbs them, and moving the patch
copies the overlapping rows in world coordinates. The patch sleeps after five quiet seconds.

The water and tile shaders sample the same texture of slopes, height and foam for surface
displacement, reflections and the distortion of submerged tiles. Impact speed controls a
short-lived sheet of water and spray. Smaller impacts around the rim break up the first
wave. A hard plunge carries air down with the swimmer.
It escapes in a trail of bubbles that lose their downward momentum and rise past the lens.
Up to 384 drops and bubbles share an instanced mesh. Larger drops disturb the surface
again when they land.

At swimming depth the chest pushes a bow wave ahead and the hips leave a trough behind.
The wave solver samples this wake every 15 cm along the swimmer's path on its own clock.
Each arm catches water 75 cm ahead, sweeps out and pulls back over 0.32 s. The hands
and the final kick disturb the water separately during a climb. Steep crests and direct
impacts produce foam. Each 60 Hz step carries it down the local slope and lets some air
escape. The shader breaks up the remaining foam into smaller streaks and patches.

**Water going over an edge** (`falls.js`). A zone's `falls` are the sills it leaves from: where, how wide, which way out, from what height to what height, and whether it comes out
of a slot (`spout`). The mesher keeps the stretches with water under them and lights them, and each becomes a sheet that follows the parabola of
something leaving the edge at 0.6 m/s, its pattern carried down with it, and a patch of foam where it lands. Nothing collides with it. The upper water is a cell or
more with its floor 0.2 m down and the level 5 cm under the edge, right up to it. The loudest one within 26 m is heard where it is (`sense.pour`).

## Lighting and distance

- **Power cuts** (`World.power`, `OUTAGE` in worldgen.js). A slow noise over the level (nodes 28 m
  apart) puts whole stretches of lights out, with a flickering edge. `cuts` in `LEVELS` sets how much
  of a level. It goes by where each light is, so the dark can begin in the middle of a hall, and it
  only touches lights, so layouts do not depend on it. With the zones that were dark already, about
  a third of the floor of each level is dark enough for the camcorder's lamp. Lights marked
  `stay: true` are never dead: the ones an archetype is built round (pool lamps, the one tube in a
  `void`, screens in a shop) and the lit way through a range of flats. The start and the exit zones
  have no cuts, so the light still leads where it should.
- Lighting is baked per block from fixtures within 13 m; the only runtime light is
  the camcorder's lamp (`lamp.js`), which goes by the brightness per cell the bake sends along
  (`lit`, for each space). Brightness
  is tuned by `light` in worldgen.js and `exposure` in `LOOK`. Level 0 is meant to
  be dingy, not bright.
- **A circuit going for a moment** (`uOutBox`, `uOutRun`, `uOutAir`: `CIRCUIT` in materials.js, one set shared by every material). `power(p)` in the shaders
  takes the baked light, the flickering part too, down to a few percent in one soft box, between two places along a line; moving one of them from lamp to lamp
  puts a hall out a row at a time. One box at a time, and nothing is baked again. `Happenings.power` is the same sum on the CPU, for the camcorder's lamp and the hum;
  the exposure follows by itself, as it goes by the picture.
- **Lamps failing in a chase** (`uFail`, `uFailWide`, in `CIRCUIT` too; failing.js). Up to four soft balls round lamps, as wide as 1.7 times their height over the floor, hardly reaching over the lamp (that is another storey) and long downwards.
  `power(p)` has them in it, so walls, props, water, balls and haze all go dark together; a lamp itself asks for it with a smaller ball (`power(p, .4)`), or the ones beside it would sag too. With nothing failing it is one comparison.
  They go through walls, which is only seen where a doorway shows both sides. The whole building going dark is the happenings' box, as wide as the world (`updateFailing` in main.js). Anything new that is lit by the bake must multiply by `power` too.
- A ceiling panel throws a soft central pool inside a broad spill. Within 3 m of a panel the upper
  wall gets extra direct light (`spill` in bake.js), fading over the top 2 m. The mesher splits a
  wall 2 m below the ceiling only where a panel reaches it. On levels 0 and 2 the bake does not see
  the plinths of desks, chairs and planters as they are. `blockers` raises a desk's monitor cell and
  a planter's foliage, and lowers a chair to its seat. The darkening at the foot of a plinth is
  strongest on the side away from the lamps.
- **The haze is one function** (`HAZE` in haze.js), and everything that is drawn uses it: `inHaze(col, p, dist, left)`. How thick it is goes by the distance
  alone (`fogDen`), how bright by the light in the *air* there and on the way there, never by the light on the surface: a lamp, the wall beside it, a prop and
  the water go to the same colour at the same place. That light is `AirLight`: one number for every 4 m of air, out of the `lit` the blocks bring, in a
  small 3D texture that repeats (two lookups a pixel; one block of 6 x 6 of them is uploaded when a block arrives or goes, nothing otherwise).
  A dark room at the end of a bright hall stays dark that way. `left` is what a dead circuit or the creature leaves of the light at p. The water has the uniforms
  of the world, all of them. A new material must end in `inHaze`, and never work out a haze of its own.
- Distance: on top of that, everything (world, water, the creature) fades into
  the level's background colour `LOOK[n].clear` between `FAR` (66 and 110 m, materials.js), short
  of the 120 m the streamed blocks always reach, so the edge of the loaded world is never seen.
  Keep `clear` a dim version of the level's haze (about a tenth of it), not black, or a long
  view ends in a hole. A level with halls too big to see across (`vast` in `LOOK`: the stadiums) goes to the haze itself there, as bright as the
  air out there is (`AirLight.far` looks for it all round, a direction a frame), or a stadium has a dark band between its roof and its field.
- **How far they see must not jump** (`sight` in main.js). It is the least of what the level allows (`Chunks.sight`: 110 m, in the sports centre 84) and of how far everything is
  there (`horizon`), and it follows that slowly. In the sports centre things used to be asked for only as they came into sight, so on a slow machine the end
  of the fade sprang 25 m back and forth all the way across a stadium. What is asked for must reach well past what is seen (94 m there): keep that margin. Blocks wholly past what they see (plus 2 m for the lens) are not drawn
  (`Chunks.look`, except in noclip). A reflected ray is never shorter than the direct one, so
  reflections lose nothing by this.

## What is drawn, and how finely

A phone draws all of this at 60 pictures a second. That works because of three things; anything new has to go along with them.

- **What is behind a wall is not drawn** (`Seen` in seen.js, asked by `Chunks.look` once a frame, when the lens is where it will be). In plan, the picture is a wedge
  of directions. It goes out from the eye row of cells after row of cells, and every solid cell (`solid`: no space in it from top to bottom, chunkgen.js) takes what
  it hides out of it. Every block that anything of the wedge gets to is drawn. That is exact and not sampled, so nothing is ever missing for a moment, and it takes less than 0.1 ms in a maze and
  0.3 ms in the halls of the airport. Mirrors lie flat, so it goes for what is seen in them too. Three to six blocks are drawn where the lens points at 25.
  Heights are left out of it: a cell with any space in it is taken to be open. So **whatever is drawn inside solid cells must be reported**: slides and belts do (`pierce` in chunkgen.js).
  Props belong to the block under their centre, and how far they hang over its edges goes with it (`reach`). A new kind of mesh in a block needs one or the other if it leaves its cells.
- In the gym (rock.js) about 600 rays a frame go through the lattice, each frame a little beside the ones before, and what one gets to is drawn for the next 24 frames.
  A cube of the shell that is solid stops a ray; the pieces do not. Out of a doorway go rays that fill what can be seen through it; in at one goes a wedge as wide as it is.
- **What is far is simpler** (`Chunks.show`). On the tape a pixel is 1.7 mm wide for every metre something is away, and nothing is made simpler before what it loses is about that big.
  Boxes lose their chamfer (9 mm) at 7 m, and are then only the three sides that face the lens (`far` in `makeDetailMaterial`): 12 corners for 24, 6 triangles for 44 (panes, and what is painted on floors, at any distance). Rods have 28, 12 or 7 sides, holds four shapes.
  The smallest things are left out altogether beyond 40 and 66 m (`batch` in details.js sorts them by size). In a mirror everything has its simplest shape (`Chunks.coarse`).

`test/seen.test.mjs` checks the first. To see for yourself, `?off=hide` draws everything there is.

## Wear and trim

Wear comes from rules, never from placement.

Per level the shader paints two things by a wall's height (`aInfo.y`: metres over its foot; 100 and up means a wall that
begins higher, over a door say, 100 + how high): the playground's pictures (layers 11 and 13) start at the skirting and go on over the doors, and the sports
centre's plaster and block work (5 and 6) have gloss paint up to 1.24 m, its colour hashed from the 24 m block the room side of the wall is in.
Steel door frames are painted steel, only levels 0 and 4 have wooden ones (`wood` in `fit`).

- **Leaks.** On levels 0 and 2, one 5 m square in four has an old leak over a tile or plaster
  ceiling (`leak` in chunkgen, from a hash of the square). The mesher writes the mark's local
  coordinates into `aInfo.yz` of the ceiling, and on level 0 of the carpet below. Horizontal faces
  have no other use for those two values. The shader draws a brown tide mark on the ceiling and a
  dark damp patch on the carpet. A few ceiling tiles are pale replacements and a few have gone dark.
- **Walls.** Dirt gathers low on walls, most where the damp and runoff noise agree, and at the
  foot of closed inside corners (the mesher darkens those vertices). On level 1 a band of dirty
  grout follows the waterline.
- **Tiles** (`tiles` in textures.js) sit slightly out of line. How light or dark each is comes from the shader, by its place in the world, so that no wall of the baths repeats itself every metre. Each one is shifted and turned
  inside its joint. The alpha of the surface texture holds grout coverage.
- **Trim** (details.js; what each level has is `fit` in worldgen.js). On levels 0 and 2 the light panels are recessed 5.5 cm (`sunk`)
  in a frame. The mesher also closes the recess, because the frame is dropped with distance. Door
  frames and skirting stand a little further off the wall. Wooden props are scuffed at shoe height.
  On level 0 the skirting beside a flight of stairs is one sloping board (`skirt` in details.js), along
  walls and balustrades alike. The moulding under the ceiling stops where the ceiling comes down in steps and in
  the thickness of an arch. A small step in a ceiling (a beam, a vault, the roof over stairs) is plaster,
  not wallpaper (`beams`), unless it is the wall over a doorway. Papered walls over 3.3 m high have a picture rail
  2.72 m over the floor of their zone. `lintels` (stairs.js) clears
  away the lintels a staircase or a hall has cut the pier from under.
- **Vents** sit along a duct (`ducted` in details.js): lines of them 5.5 to 7.5 m apart, one every 4 m, all one way in a zone, one in five left out.
- **The baths' fittings.** A pipe needs three metres of straight wall. Drains come at most one to a
  square of 4 m, on level floor. A lamp gets a metal lip only if it has a well of its own.
- **Cracks.** Each strip of wall is drawn a millimetre bigger than it is, all round (`lap` in chunkgen.js), as edges
  beside stairs do not meet corner to corner and what is behind would shine through in dots.
