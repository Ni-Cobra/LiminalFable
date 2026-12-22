# World model

The one idea to understand before touching the generator: cells, storeys, blocks, zones, portals,
keep, exits, open and planned levels, per-cell data. Part of the agent docs; start at
[AGENTS.md](../AGENTS.md).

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
- **Exits**: one per 4×4-block region (`exitBlock`, `RG`), except that regions whose exit would lie
  within 5.6 blocks of the start have none (`START_CLEAR`; `exitBlock` / `exitInfo` return null
  there, so scan two regions around a point, as `nearestExit` does). The start is a block whose
  nearest remaining exit is 5.6–6.8 blocks (about 135–165 m) away (`_pickStart`). The exit block and the start block are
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
furniture. Some objects in the offices, mall and estate sink into the floor or
a solid wall. In the offices they can also hang out of the ceiling. These are
visual details with no collision cells. The rotated bounds limit the exposed
part to 15 cm above the floor or out from the wall, and 59 cm below a ceiling
over 2.94 m high. An upright flask by the skirting stays close to the wall.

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
  (`lit`, `lit2`). Brightness
  is tuned by `GAIN`/`AMBIENT`/`BOUNCE` in chunkgen and `exposure` in `LOOK`. Level 0 is meant to
  be dingy, not bright.
- A ceiling panel throws a soft central pool inside a broad spill. Within 3 m of a panel the upper
  wall gets extra direct light (`spill` in chunkgen), fading over the top 2 m. The mesher splits a
  wall 2 m below the ceiling only where a panel reaches it. On levels 0 and 2 the bake does not see
  the plinths of desks, chairs and planters as they are. `blockers` raises a desk's monitor cell and
  a planter's foliage, and lowers a chair to its seat. The darkening at the foot of a plinth is
  strongest on the side away from the lamps.
- Distance: on top of each level's own fog, everything (world, water, the creature) fades into
  the level's background colour `LOOK[n].clear` between `FAR` (66 and 110 m, materials.js), short
  of the 120 m the streamed blocks always reach, so the edge of the loaded world is never seen.
  Keep `clear` a dim version of the level's haze (about a tenth of it), not black, or a long
  view ends in a hole. Blocks wholly past `FAR[1]` (plus 2 m for the lens) are not drawn
  (`Chunks.update`, except in noclip). A reflected ray is never shorter than the direct one, so
  reflections lose nothing by this.

## Wear and trim

Wear comes from rules, never from placement.

- **Leaks.** On levels 0 and 2, one 5 m square in four has an old leak over a tile or plaster
  ceiling (`leak` in chunkgen, from a hash of the square). The mesher writes the mark's local
  coordinates into `aInfo.yz` of the ceiling, and on level 0 of the carpet below. Horizontal faces
  have no other use for those two values. The shader draws a brown tide mark on the ceiling and a
  dark damp patch on the carpet. A few ceiling tiles are pale replacements and a few have gone dark.
- **Walls.** Dirt gathers low on walls, most where the damp and runoff noise agree, and at the
  foot of closed inside corners (the mesher darkens those vertices). On level 1 a band of dirty
  grout follows the waterline.
- **Tiles** (`tiles` in textures.js) sit slightly out of line. Each one is shifted and turned
  inside its joint. The alpha of the surface texture holds grout coverage.
- **Trim.** On levels 0 and 2 the light panels are recessed 5.5 cm (`panelInset` in details.js)
  in a frame. The mesher also closes the recess, because the frame is dropped with distance. Door
  frames and skirting stand a little further off the wall. Wooden props are scuffed at shoe height.
