# Rules that keep it safe

Walkability, swimming and the things learned the hard way: what the generator test checks and how
to build so it passes. Design principle 6 in [AGENTS.md](../AGENTS.md).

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

