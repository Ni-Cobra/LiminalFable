# The props, one by one

What `node tools/audit.mjs all` shows of every prop of the levels that are worked on (not the airport), with a verdict: **good**, **rebuild** to the standard in [models.md](models.md), or **remove**.
In each level the worst and the most seen come first; across the levels, begin with the list below. *a block*: how many there are to 24 x 24 m, seed 1234. When one is done, take its line out and add it to what is done; if one becomes good by itself, say so.

Props that several levels share are done once, by whoever has the level they are listed under first: `sofa`, `cartons`, `archive`, `mug`, `flask`, `radio`, `suitcase`, `fan`, `paintpots`, `tilestack`, `bucket`, `ladder` (offices), `lockers`, `shower`, `wetsign`, `mopbucket`, `kickboards` (baths), `vending` (mall).

## First of all

What stands beside the new ones and gives the old quality away most, in the order in which it does. One to a line is one piece of work; whoever takes a level does its share of these before anything else.

1. **Tables**: `pupil` with `smallchair` (playground, 3.9 and 4.3). The mall's tables and counters are done.
2. **Lockers**: `lowlockers` in the playground, from the recipe of `lockers` (craft-changing.js).
3. **Curtains and cloth**: the curtain of `photobooth` and of `playtheatre` (`k.curtain`), `towel`, `bed`.
4. **Next to the loungers**: `bathchair`, `slipper`, `float`, `hooks`.

## The offices (level 0)

Done: `chair`, `desk`, `monitor`, `keyboard`, `papers`, `files`, `basket`, `phone`, `watercooler`; on and round the desks `cartons` (the mall's racking is stacked with them too), `archive`, `sheet`, `binders`, `mug`, `flask`, `fan`, `radio`, `pencils`, `copier`, `copieropen` (`craft-desktop.js`, `craft-lived.js`); in the rooms `partitions`, `whiteboard`, `sofa`, `picture`, `deadplant`, `coatstand`, `posttrolley`, `socket` (`craft-rooms.js`); left by whoever was working there `paintpots`, `tilestack`, `bucket`, `ladder` (`craft-works.js`); `suitcase` (`craft-goods.js`).

| Prop | a block | Verdict | What is wrong, what it should be |
| --- | --- | --- | --- |
| `doorframe` | 0.31 | good | Architecture |
| `stood`, `hung` | 6.07, 3.49 | good | Marks, not things |

## The baths (level 1)

Done: `lounger`, `lifering`; `lockers`, `shower` (craft-changing.js).

| Prop | a block | Verdict | What is wrong, what it should be |
| --- | --- | --- | --- |
| `slipper` | 1.46 | rebuild | Looks like nothing at all. A moulded sole with a heel cup (`loft`), a strap that is a bent sheet |
| `float` | 1.43 | rebuild | A stepped board. An outline with radii (`extrude`, r 8 mm) in foam, a hand slot, a bite out of one. `kickboards`: the same, stacked, split into single ones |
| `towel` | 1.04 | rebuild | Planks. `cloth`, crumpled, in `terry`, and one folded on a bench |
| `bathchair` | 0.59 | rebuild | The one white plastic chair there is everywhere, and it is not that. One shell with arms, slots in the back (`extrude` in `bend`), ribbed legs, gate marks, stacked scuffs |
| `hooks` | 0.93 | rebuild | A board with pegs: cast double hooks, screws, a lifted varnish, a forgotten towel |
| `drinkfountain` | 0.38 | rebuild | Pressed steel basin (`loft` with a wall), a bubbler, a push button, a drain; flickers |
| `hairdryers` | 0.40 | rebuild | Moulded wall dryers with a hose (`coil`), a shelf, a mirror that is not one |
| `mopbucket` | 0.51 | rebuild | A moulded bucket with a wringer, castors, a mop with strands (`tube`s or `cloth`); flickers |
| `wetsign` | 0.41 | rebuild | Good at a distance. A moulded A of two shells with a hinge and a grip, a worn pictogram |
| `weighscale` | 0.27 | rebuild | Cast iron plate, a column, a beam with two weights that slide |
| `tilebench` | 0.19 | rebuild | Use the kit of `bench` (craft-sport.js): slats on wall brackets, or tiled concrete |
| `tileboxes` | 0.12 | rebuild | With `cartons` (`carton` in craft-lived.js) |
| `laundrycart` | 0.07 | rebuild | A canvas bag in a tube frame (`cloth` or `loft`), castors |
| `lanereel` | 0.04 | rebuild | Passes; discs on a line are right, the frame is not |
| `highchair` | 0.04 | rebuild | Bent tube, a moulded seat, treads; it is looked up at |

## The mall (level 2)

Done: `cafechair`, `upchair`, `trolley`; `table` (a café table on a cast foot, a canteen one, a kitchen one), `mealtable` (with a `tray` left on one now and then), `counter` (three fronts, a plinth with shoes, a checkout) with its `till`; `retail`, `bookcase`, `shelf` (bays of a metre with what is left on them built in: `craft-shelves.js`); `rack` (garments on hangers); `wardrobe`, `chest`; `display` (now single `television`s and recorders); `seats` (single `seat`s); `casestack`, `shopbasket`, `shopbaskets`, `dressform`, `bottle` (on tables, on floors, in the gym) (and `bench`, `phone`, `files`). Removed: `standee`, `coinhorse`.

| Prop | a block | Verdict | What is wrong, what it should be |
| --- | --- | --- | --- |
| `front` | 1.57 | good | A shop front: architecture |
| `servery`, `galley` | 0.77, 0.38 | rebuild | Stainless steel: folded edges, a tray rail of tube, a sneeze guard on posts, wells with pans |
| `menu`, `marquee`, `poster` | 0.77, 0.05, 0.09 | rebuild | A light box with a real frame, a diffuser that is brighter over its tubes, one tube out |
| `fakeplant`, `planter` | 0.38, 0.06 | rebuild | Leaves are bent blades (`grid`), a moss of foam, a pot with a rim |
| `vending` | 0.21 | rebuild | Rounded door, a real window with coils (`coil`) and shelves behind it, a keypad, a flap. It hums and is walked up to |
| `photobooth` | 0.05 | rebuild | A curtain of `cloth`, a stool, a panel with sample strips |
| `freezer` | 0.15 | rebuild | Curved sliding lids, a bumper, a grille |
| `foldtables` | 0.28 | rebuild | Folded legs in outline, a trolley under them |
| `worklamp`, `floorlamp` | 0.21, 0.05 | rebuild | A tripod of tube, a caged lamp with a lead; a shade that is a `lathe` of cloth, thin |
| `rollcage` | 0.14 | rebuild | Welded mesh (`mesh`), a base of wood, castors |
| `bed` | 0.19 | rebuild | A mattress is a `cushion`, the spread a `cloth` |
| `gumball` | 0.14 | rebuild | A glass globe (`lathe`), cast body, balls in it |
| `ropes` | 0.04 | rebuild | Posts are a `lathe`, the rope a `cable` with sag, hooks |
| `balustrade`, `escalator`, `newel`, `rib`, `services`, `dockedge`, `screen`, `trailer`, `fountain` | 0.58, 0.06, 0.02, 0.70, 0.20 | good | Architecture, or too far off to matter; `newel`, `fountain` and `trailer` flicker |

## The sports centre (level 3)

Done: `treadmill`, `bench`; the weight room `press`, `legpress`, `squat`, `cable`, `pulldown`, `bike` (made of the same parts, `craft-gymkit.js`), `dumbbells` (a rack with each `dumbbell` in it by itself), `plate`, `barbell`, `gymstack`, `gymrack`; the changing rooms `lockers` (a column at a time, the baths' too), `shower` (the baths' too), `gymbin`, `gymext`, `gymhose`, `gymstretcher`, `gymcouch`; the halls `vault`, `gymhorse`, `box`, `beam`, `mats`, `goal`, `hoop`, `bat`, `racket`, `paddle`, `javelin`, `hurdle`, `cart`, `gymscrub` (and the mall's `scrubber`), `shoe`, `cone`, `kettlebell`, `skipping`, `bottle`; the balls (pentagons, pebble, stitches, finger holes, scuffs, flat where they lie: materials.js).

| Prop | a block | Verdict | What is wrong, what it should be |
| --- | --- | --- | --- |
| `gymaid` | 0.91 | good | A box, as it is in life. Rounder corners would do |
| `gymfuses`, `gymvalves`, `gymrun`, `gymduct`, `pipes` | 0.65, 0.19, 0.70, 0.20 | good | Services on walls, architecture. `gymfuses` could do with a lip round its doors |
| `gymboard`, `courtwall`, `gymstencil` | 0.05, 0.05, 1.04 | good | Flat, as they are |
| `chairs`, `shoes`, `scoreboard` | 0.01 | rebuild | The bowling alley's seats and shoe rack, and the scoreboard out on a field: seldom seen |

## The playground (level 5)

Done: nothing yet.

| Prop | a block | Verdict | What is wrong, what it should be |
| --- | --- | --- | --- |
| `smallchair` | 4.26 | rebuild | 4.3 a block. `cafechair` (craft-shops.js) at the size of a child: call `chair` with a scale and plastic colours. `playstack` is a pile of them: `split` |
| `pupil` | 3.89 | rebuild | 3.9 a block. A laminate top with a groove for pencils and an inkwell hole, a steel tray under it, legs of tube with a foot rail |
| `shapes` | 0.27 | rebuild | Foam blocks in cloth that look like cloth boxes. `box` in `vinyl` with r 25 mm, seams and a zip, dented |
| `blindclock` | 0.56 | rebuild | Half in the wall, flat. A moulded rim, a domed glass, no hands |
| `board` | 0.49 | rebuild | A chalk board: a frame with a tray, chalk and a felt, smears of what was wiped (flickers) |
| `pegs`, `cubbies` | 0.42, 0.27 | rebuild | Painted boards with radii, hooks, a name plate each; cubbies as single bays |
| `teacher` | 0.26 | rebuild | `desk` shape 1 (craft-office.js) will do as it is: ask for it |
| `toyshelf`, `tower`, `laid` | 0.26, 0.15, 0.10 | rebuild | Toys that are toys: a stacking ring is five `lathe`s, a block has letters nobody can read |
| `rocker` | 0.10 | rebuild | Flickers. Two cut outlines of plastic board bolted to a spring (`coil`), a seat, handles |
| `toadstool` | 0.14 | rebuild | Stacked discs: one `lathe`, cracked paint |
| `playsink`, `trough` | 0.15, 0.04 | rebuild | Moulded sinks (`loft` with a wall), taps; paint in the corners |
| `playboat` | 0.07 | rebuild | Bent plywood (`sheet`), flickers |
| `playtheatre` | 0.04 | rebuild | Curtains of `cloth`, cut outlines |
| `wallbars`, `mess`, `playshoes`, `lowlockers`, `playchange`, `playrolls`, `playdress`, `playsand`, `playeasel`, `parkbench` | 0.16, 0.14, 0.19, 0.09, 0.12 | rebuild | Pass at 6 m, not at 1.5: radii, bolts and grain. `parkbench` is `bench` shape 2 with a back |
| `swingseat`, `swingframe`, `seesaw` | 0.04, 0.02, 0.02 | rebuild | Chain (a `coil` far off, links near by), a rubber seat; the seesaw is a staircase |
| `net`, `inflated` | 22.14, 0.07 | good | Seen in hundreds; made for that |
