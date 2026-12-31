# Rules that keep it safe

Walkability, swimming and the things learned the hard way: what the generator test checks and how
to build so it passes. Design principle 6 in [AGENTS.md](../AGENTS.md).

`npm test` models the player as a 2×2-cell footprint (radius 0.28 m cannot pass a 1-cell gap) and
checks, per zone: all portals mutually reachable, and every node reachable by generous moves can
walk (or swim, or climb) back. The model is written once, in `genlib.js` (`stances`: where a body can stand on a
footprint; `sameSpaces`; `climbTop`), and shared by the test, `nav.js` and the player.

**Steps.** On foot the body goes up anything no higher than `STEP_UP` (0.5 m) without a jump, and down as
much without falling. It is a step only if there is room for the whole body on it (`Player.collide`, `tight`): with a ceiling, a lintel
or a chute too low over any part of the circle at that height it is a wall, just as the model has no stance there. A
lintel one cell before the step is no hindrance. The generator's own stairs still rise 0.2 m a cell. The feet are on a step at
once; the weight and the picture glide along the slope of the flight (`glide.js`, [camcorder.md](camcorder.md)).

**Climbing walls in rooms** (`holds.js`, `climb.js`; levels with `climbs`). Each space of a cell has a mask of the sides
on which its wall has holds (`hold`, bit per side in the order of `SIDES`: W, E, N, S). In the model a body on a footprint
may go up a side if both cells of the footprint on that side have holds there, the wall ends (`wallTop`) at the
same height for both to within a step, there is room for it over its head all the way, and there is a place to stand on the footprint two cells on. It
may always drop off again (by letting go of Space). So:

- Give a wall that must be climbed holds over **at least two cells**, square on to a footprint you can stand on,
  and at least two cells of floor to stand on beyond its edge (`service` works on a 1 m grid for this).
- Nothing may hang over the way up: not a deck, not the roof of a tunnel next door.
- The holds themselves need no thought. They are a pure function of (seed, wall, place), every four tiles have one,
  and the mesher and the hands use the same list (`columnHolds`).

**The climbing gym** (`rock.js`) is not made of cells, and the model above does not apply inside it. It has one
rule instead: a face is either level enough to walk on (`n.y` ≥ `WALK_NY`, 0.7, about 45°) or it has holds on it
(`faceHolds`; where nobody has set any, on a steel ceiling say, palms and shoes do). The air is one connected piece, with
room in it for a body, and every floor, terrace and platform has sides that can be climbed down or a floor under it, so whoever can walk and climb gets to all of it, and out of all of it.
Never make a face that is neither, and never fill an opening or a well (rock.js). In a cleft too narrow to fall through, the body stands (`wedge` in player.js).

`test/climb.test.mjs` sends the real operator up made-up shapes at every angle and up walls the generator counts on
in real rooms, then lets one loose in the gym with random keys: neither the body nor the lens may ever be inside anything.

**Getting up onto things** (`getup.js`, `LEDGE_UP`: 1.5 m). Space in front of anything more than a step high (from 0.3 m, in fact) with room on it, or on a touch
screen walking into it for 0.3 s, and the body climbs onto it: one big step up to 0.75 m, a knee up to 1.1 m, both hands above that. It needs the same room on
top as a footprint of the model, and over the place it comes from `STOOP` (1.3 m) above the edge: they go up bent over.
Something one cell thick, too thin for a footprint, they climb over, and down the other side if that is no more than 1.75 m under its top; otherwise they stand on it.
Not out of deep water (there it is `CLIMB`), nor across a gap, nor in balls, nor in the gym, nor onto the sides of the mall's way out (the balustrades and the parapet round its well: `sideOf` in escalator.js). No way through a zone may *need* it (`moves` in the test does not have it; `Nav` only with `{ ledges: true }`),
but the test's generous moves do, thin walls included (`thin`): wherever somebody can get to like this, there must be a way back out, on foot or like this. So

- anything that is to keep a body out for good is higher than 1.5 m, or goes up to the ceiling; a railing, a counter, a half wall is only something to go round or to climb over;
- a place shut in by such things needs as much headroom on its inside as on its outside: under a lower ceiling the way in is one way.

**Jumping** (`jump.js`, `player.js`). Routes remain walkable without jumping. One press of
Space on foot, with nothing to get up on, starts a countermovement. Standing still it is a hop: 0.12 s and 0.25 m. On the move it is a jump: about 0.30 s walking
and 0.20 s sprinting (0.36 s from a stand with a gap ahead). The last stride shortens at a drop. The operator looks along the
run-up for the far bank and aims a shoe-length onto it, keeping their pace over flat ground.
The push gives a 0.83 m rise under 9.81 m/s² gravity, enough to get onto anything up to `JUMP_UP`
(0.8 m) that they come down on; as they come over the edge they lean onto what they have just cleared (`Jump.lean`). Horizontal reach at takeoff height
is capped at 3 m, or 4.6 m sprinting. A lower floor leaves you in free fall with the same
momentum. The normal step allowance is disabled during flight and the plunge, so a near
miss cannot turn into a stair step. The lowest ceiling over the body limits the arc.
On a touch screen there is no Space: `autoJump` presses it for you, at a drop with a bank at about the
same height within the push's reach (never by a way out; anything a jump could land you on is only a step);
otherwise you walk, which routes never need more than. Walking into a wall with holds on it takes hold of it,
and the finger on the arrows is what holds on: lifted, they drop.
There, deep water is swum up while you move and sunk in when you let go.

**Doors.** Routes do not depend on the help the operator's feet give in finding a doorway
(`doorway.js`, see [camcorder.md](camcorder.md)). It only ever leads onto floor the body could walk
to by itself, never over a drop.

**Belts** (the airport; `ride.js`). In the model a belt is a floor like any other, a step high, but that no route may go against one that runs. Where one goes through a wall the model sees no way at all: only somebody lying on it gets
through, so both sides must be places with a way out of their own. They get up again on the far side by themselves; at the end of a belt that stops short they stand on it. The aircraft's door (`boarding.js`) is the one thing that shuts behind anybody, and in it, at the very end, the floor goes: where it has, the cells are solid.

**Swimming** (`genlib.js`; the same rule in the test, `nav.js` and `player.js`). In water more
than `SWIM` (1.3 m) deep over the floor, holding Space keeps you at the surface: a footprint
stands on `support(F, wat)`, the floor or the water surface minus `SWIM`, so you float with your
eyes about 0.3 m above the surface and need 0.45 m of headroom over it. That surface swimmer is
what the model checks (nav.js routes it, and the scripted players in the encounter test hold
Space). You swim at `SWIM_SPEED` (75%) of your pace on land (running and fear still count);
wading slows you down to that and no further (`wade`). You get out of deep water by swimming
into an edge whose floor is at most `CLIMB` (0.3 m, a riser) above the surface: in the model, a
swim node may step to a valid node two cells off (or one) whose floor is no higher than that.
The model checks steady traversal. At entry a fall carries you down immediately, with drag
increasing as the torso enters the water. Even with Space held, the first upward pull waits
until the feet are 1.84 m down or reach the bottom, whichever comes first. Wading off a
submerged shelf skips that plunge. The horizontal swimming pace varies with each arm pull.

**Sections and ladders** (`sections.js`, the baths). Where two zones stand further apart than a few stairs, a *junction* joins them:
a rectangle against the wall in the lower one (and, for a long flight, a strip in the upper), that no archetype may draw on (`c.bar`), with `PAD`
cells of level floor at its end, which are `keep`. So an archetype only ever has to reach level floor, as with any doorway: `mouth`, `seedOf` and
`interior` go by `p.end` and `p.m`. The rectangles of the four sides of a block never meet (each lies between cells 14 and 34 of its edge and is at most 13
deep), and the middle 20 × 20 cells of the block are always the archetype's.

- **A ladder** is two cells of wall side by side, the first an even one, with their `hold` bits set. The model needs nothing new for it (`climbTop`), but
  that a swimmer may take it as well. `ladderHolds` has its rungs, for the hands and for the mesher; it goes 1.75 m down under water.
- **A fall** only leads down. Every junction can be passed both ways but those with `one` set, and of these there is at most one on the ring of four edges round
  every other corner of the grid of blocks (`oneWay`). Each edge is on one such ring, so the other three edges of it are the way round. `test/gen.test.mjs` checks that
  (`borders`), and that whoever comes down one can go on from there.
- **Under a fall** the water is 3.4 to 8 m deep (a body goes 3.4 m under from 10 m up) and 3.5 to 4.5 m long, which a runner flies over. So over its far end there is a wall, with
  the floor in under it: they come down that into the water. `test/climb.test.mjs` walks and runs over them, and climbs the ladders.
- If the junctions leave an archetype no way to some doorway (`seal` returns false; one zone in ten thousand), `build` gives it up for plain passages.

**Climbing out** (`Player.grab`, `climbOut`). Swim into a low edge with your head clear.
The whole landing must have room for the body. Hands take the weight, legs tuck, then the
body moves across onto the deck. A climb onto dry tile takes 1.63 s including putting down
and picking up the camcorder (see [camcorder.md](camcorder.md)). On a submerged shelf
the operator keeps the case up and pulls onto the shelf in about half a second.
The grab follows the direction of the stroke. If you reach a wall while still rising,
you can keep pressing diagonally into it even when the wall has stopped your forward
motion. Hold Space through the climb and walk away. Only a fresh press starts a jump.

**Buoyancy** (`player.js`). A plunge and a passive descent use the same forces. As the body
enters, buoyancy builds to 72% of its weight with the feet 1.65 m down. Drag opposes vertical
motion and scales with speed squared. Its coefficient grows from 0.15 to 0.47 per metre
over the first 12 m below the swimming position to model the limbs spreading out. The
shaft drop carries about 17 m/s into the pool and slows to 2.4 m/s near the bottom.
Letting go of Space at the surface builds to about 3.3 m/s before slowing to the same pace.

Underwater you move at `UNDER` (85%) of your swimming pace. Space swims you back up at
`RISE` (3.6 m/s). There is no time limit. `held` measures time underwater for the gasp
when you surface. From rest, a trip to the floor and straight back takes about 3 s
underwater in a 6 m pool, 6.7 s at 12 m and 9.5 s at 16 m. A 30 m well takes about 19 s.

The freedom to sink never traps anyone, because every cell column is one open interval (nothing
overhangs on the baths): straight up is always the way back to the surface node you came down
from, provided nothing comes lower over deep water than a swimmer's head. `test/gen.test.mjs`
checks that (`C - wat >= 0.45` over all water deeper than `SWIM`), and player.js stops a rising
body under any ceiling rather than pushing it sideways. How deep water is does not matter to the
model; only the surface does.

**Balls** (`genlib.js` `SINK`, `ballPace`; `pit.js`; the playground). A body rests `SINK` (1 m) under the top of them, or on the floor if
that is nearer, and goes at `ballPace` of its pace on land (30% at that depth). From anywhere in them it can crawl out onto any floor
at most `CLIMB` above them, over an edge as high as that makes it. In the model a footprint with balls in it has `S.swim` 2 and `S.out`, the
highest floor it may leave onto; nothing else is different. So a pit may have sheer sides and any depth, as long as

- some edge of it is a floor no more than `CLIMB` over the balls, straight for two cells, with two cells to stand on beyond it, and
- it has no cove narrower than three cells (`sea` rounds them off): a footprint half in it is wedged.

A fall carries the body deeper: they pack under the feet (the force grows with depth^1.2, equal to its weight at `SINK`) and those thrown aside take
its speed (`DRAG`). Feet end up 1.8 m down after half a metre, 2.2 after two, 2.5 after five, 3.1 after fifteen, and stay there: balls lock,
they do not float you. None of this is a hard landing (`Player.land`: bent knees, lost pace): they slump, and if there is still speed left at the floor of the pit it is a thud. Space, or trying to walk, heaves you up at about half a metre a second. There is no time limit under them, and nothing over them
but the open air, so nobody is ever trapped.

**Slides** (`slide.js`) are not in the model as ways. The test sends nobody down them for a route, but where one ends has to be somewhere the
body can walk away from, like anywhere it can fall (`node test/gen.test.mjs` checks both ends). Their tubes are not cells: `Slide.fend` pushes a walker out
from under or beside one.

On levels with storeys a node is a footprint *in one space of each of its cells*; you can only change
storey where the two spaces are not both present in a shared cell (by stairs or up a wall, never through a deck).
Things learned the hard way:

- Passages must be **≥ 2 cells wide**. Adjacent cells are walkable up to 0.5 m (`STEP_UP`); generated steps
  are 0.2. Anything meant to stop a body must be higher than that.
- Stairs cut into a platform or basin need two cells of untouched floor around them, or two
  flights can wall off a pocket (see `CARPET.plinths`).
- Staircases between two sections (level 0, `stairs.js`) end on a ring of plain floor at least two cells wide, all round them but for the wall they start from: whatever
  they are put down on is cut in pieces, and the ring is what joins it up again. A new kind only has to go from its doorway to the edge of its sheet by risers, at least
  two cells wide, and fit 32 risers or be left out of `choice` for that many. A drop beside it needs nothing: the same stairs lead back up. A rail is 1 m over the step
  beside it, one cell thick (nobody can stand on it), under a sloping coping (`coping`).
- For free-form height, make the field 1-step Lipschitz (see the min-plus envelope in
  `CARPET.hills`) or derive it from a distance field (`CARPET.terrace`); both are walkable by
  construction. If it is meant to be ground and not steps, hand it to `relief` (relief.js): it is averaged after that, so it stays under one riser a cell.
- On such ground a body stands on what is under the middle of it (`Player.collide`); an edge counts only if it is higher than a slope could be there (`RAMP`). It is never a gap, nor a ledge.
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
- A wall you are meant to see over (`halfwalls`) must be higher than a jump (`JUMP_UP`, 0.8 m) and low enough to look
  down past (1.1 m at most). You can climb over it (`getup.js`), in a second and a half; the creature flies over it, and slows down for that as for anybody climbing. Walking is still
  the way: give such a room more ways through than a
  spanning tree: about half of the other walls have an opening too, some of them wide.
- After touching `worldgen.js` or an `arch-*.js` file, run `npm test` (pass a larger radius, e.g. `node
  test/gen.test.mjs 14`, for more coverage) and dump a few zones to look at them (`TRAPS=1` shows
  where the trap footprints are).

