# Props that pass for real: the standard, the kit, how to work

Somebody who saw one frame of the tape must take a prop for the real thing. That is the whole standard; what follows is how to get there. Part of the
agent docs; start at [AGENTS.md](../AGENTS.md). Which props are still to be done, level by level, is in [props.md](props.md).

There are two kinds of prop. The old ones are put together out of boxes, cylinders and balls (`models*.js`, one `box(...)` a part). The **crafted** ones
(`crafted.js`, `craft-*.js`) are modelled with the kit (`kit.js`). A crafted recipe of the same name takes the old one's place everywhere at once: on the
floor, on a desk, half in a wall, kicked over. Architecture (trims, skirting, vents, belts, marks on the floor) stays as it is.

## What it must have

| | What | How it is measured |
| --- | --- | --- |
| Measure | Real dimensions, of the real thing, to the centimetre. If the level gives it an odd size, stretch what is made to measure (a top, a slat), never a handle, a wheel, a screw | the sheet at 6 m, beside somebody 1.75 m tall |
| Silhouette | It can be told what it is from its outline alone. Tubes bend with a radius, shells curve, cushions have a crown | cover the picture but for the outline |
| Edges | Every edge has the radius it was made with: 0.5 mm folded steel, 2 to 4 mm moulded plastic, 3 to 6 mm sanded wood, 8 mm and more what is upholstered | no box with `r: 0` larger than 5 cm that is seen near by |
| Made of parts | It is assembled: gaps of 2 to 4 mm between drawers, screws, feet, castors, hinges, a lead at the back. What holds it up is there | `floating` 0, or you can say what each one is |
| Material | Two to five finishes, each what the thing is made of. Never one for all of it | `finishes` |
| Wear | Where hands, feet and wheels go: `wear` and `grime` differ from part to part | the sheet by the lamp |
| All round | Back and sides too: they are pushed about, and seen from there | the side picture |
| No flicker | No two faces in one plane: a part stands 0.5 mm or more off what it is fixed to, or goes into it | `flicker` under 5 cm2, `inside out` 0 |
| Nothing to read | Marks and labels are shapes (`k.print`) | |

Triangles, near by / from 3 m / from 9 m / from 24 m. The kit makes the last three by itself; if they are over, something small is made too finely
(`k.near`), or something bent has too small a `radius`. `test/crafted.test.mjs` refuses more than 14,000 / 4,500 / 1,800 / 850, or 620 kB; what a prop may
cost before it is a reason to look again is less, and in [What it may cost](#what-it-may-cost).

| Size | Usual | At most |
| --- | --- | --- |
| Held in a hand (mug, shoe): up to 22 cm | 300 to 1,200 / 300 / 100 / 40 | 2,500 / 1,000 / 300 / 120, 110 kB |
| On a desk (telephone, screen): up to 70 cm | 1,500 to 4,500 / 1,000 / 300 / 100 | 5,000 / 2,000 / 500 / 220, 230 kB |
| Furniture (chair, bench, locker) | 1,500 to 5,000 / 1,000 / 350 / 200 | 8,000 / 3,500 / 1,200 / 600, 400 kB |
| ... more than five of it to a block (lockers, shelves, cinema seats) | 1,500 to 4,000 / 1,000 / 300 / 120 | 8,000 / 1,600 / 600 / 300 |
| The one thing a room is remembered for | 5,000 to 9,000 / 3,000 / 1,000 / 500 | 13,000 / 4,000 / 1,600 / 800 |

Do, and do not:

- **Do** look at the real thing in your mind before you write: how is it made, in how many pieces, how thick is each, what holds what? Write the numbers down first.
- **Do** say what is behind: a drawer has a gap round it and something dark in the gap, a basket has an inside.
- **Do** let one of the shapes be the odd one: a drawer not quite shut, a towel left on it, the bottle nearly empty. Variation is in `dress` (colours, free) first, in `shapes` (memory) second.
- **Do not** use pure black, white or strong colours. Black plastic is `0x35363a`, white is `0xdcd9ce`; a chair is not red, it is `0x6a3f44`. Under the level's light and through the tape all of it gets stronger.
- **Do not** make a surface interesting with more boxes on it. If it looks plain, it wants a radius, a seam, another finish, or nothing: a filing cabinet is plain.
- **Do not** tidy. Things stand a degree off true; a card is missing; one castor points the other way.
- **Do not** draw a long row as one model: `split` it (see `files`).

Parts that several props of one kind share are written once and called (`craft-gymkit.js`: the weight room's frames, pads, stacks and discs). `turned` there is a lathe with as many edges as you say and every corner sharp, for what would otherwise come out too fine.

## How to work

1. `node tools/audit.mjs NAME` and look at what there is. Say in one sentence what gives it away.
2. **The numbers.** Write down the real size of every part, before any code. If you do not know one, think of a hand, a door or a brick beside it.
3. **Copy the nearest recipe there is** and change it, rather than starting from nothing:

   | It is | Start from |
   | --- | --- |
   | A steel cupboard, locker, a row of anything | `files` (gaps, folded edges, `split`) |
   | Shelving, and what is left on it | `retail`, `bookcase` (`craft-shelves.js`: what there is is chosen first, from `r`, and then drawn) |
   | Anything that hangs | `rack` (`craft-clothes.js`) |
   | A table, counter, carcass of wood or board | `desk` (a top with another edge, `with` for what lies on it) |
   | A frame of bent tube | `cafechair`, `trolley` |
   | Anything stuffed | `chair` |
   | Bent wood, a seat of plywood or plastic | `cafechair` |
   | A moulded casing: machines, appliances, screens | `monitor`, `watercooler`, `treadmill` |
   | Glass, bottles, clear plastic | `watercooler` |
   | Cardboard | `carton` (`craft-lived.js`; use it, do not draw another) |
   | Leaves, anything painted in soft patches | `deadplant`, `picture` (`craft-rooms.js`) |
   | Round and hollow: bins, pots, pails, mugs | `basket` shape 0 |
   | Wire | `trolley`, `basket` shape 1 |
   | Cloth lying or hanging about | `lounger` shape 2, `treadmill` shape 1; a curtain is `k.curtain` |
   | Something on a wall (its wall is at `-d / 2`) | `lifering` |
   | Small, and looked at from close by | `phone`, `keyboard`, `papers` |

4. **Silhouette**: only the big shapes, `node tools/audit.mjs NAME:0`, and compare with what a photograph would show. Do not go on until it is right.
5. **Parts and materials**, then **wear**. Judge it in the pictures off the tape, near by and at 6 m: that is where it is seen. The three clean ones are there to find mistakes.
6. Be hard on it: would a stranger take that frame for a photograph? If not, name the one thing that gives it away and do that, and nothing else. Look again.
7. All its shapes, then `node test/crafted.test.mjs NAME`, which refuses what flickers, is inside out, too fine or larger than it says, and tells you where. Once in the game itself ([tools.md](tools.md)).
8. Make it rarer: a line in `FEWER` (`sparse.js`) if it stands on cells of its own, else a smaller chance where details.js, traces.js or extras.js put it. A third less is usual.
9. Delete the old recipe from `models*.js`, and move its line in [props.md](props.md) to what is done.

A sheet takes three seconds. Look a dozen times: nobody gets it right from the code alone.

### What gives it away, and what to do

| In the picture | It is |
| --- | --- |
| It looks like dark glass, or you see its far side from inside | Inside out: the rows and columns of a `grid`, or the outside of an open `lathe`, go the wrong way round (an outside is told from the bottom up) |
| It lies on its back, or is turned by a quarter | Draw it as you see it and place it with `k.lying` (a top) or `k.side` (a profile), not with angles you guess |
| Like painted concrete | Too much `grime` on a large plain surface. 0.3 to 0.6 on steel; 0.8 only on what is walked on |
| Orange wood | The colour is too strong: `0x94704e`, not `0xb06a30`. The grain brings its own red |
| A black hole | Darker than `0x30..`. Only `dark`, in gaps, may be |
| Like a toy | Too clean, too round, one finish, one colour. Real things have a second material at every joint and edge |
| Like a drawing | Edges with no light on them: `r: 0` somewhere large, or a gap drawn as a dark box where there should be a gap |
| Print that shimmers or is not there | It is in the face. Let what is printed stand 0.5 mm in front of it |
| Light comes through where a lid sits | Leave no more than 2 mm, or close the shape: a `lathe` that begins and ends at radius 0 has a bottom |
| Cloth like a sheet of tin | It fell on nothing: tell `cloth` every solid it lies on, a little larger than it is; `crumpled: .3` |
| It floats | The shadow says so: something must reach y = 0 |
| Thousands of triangles too many | A `bend` with a small radius (it goes for everything in it), a `coil` with too many turns, small lathes that want a `k.near(0, ...)` |

## A recipe, step by step

A pedal bin. **The numbers**: twenty litres, so 295 across and 430 high up to the lid; steel sheet of 0.6 mm, folded over a wire at the rim (4 mm round); a domed lid 50 high, 7 wider than the body, hinged at the back; a pedal
of 7 mm wire with a rubber on it, 70 wide, 60 in front; three rubber feet, 15 high. It is round and hollow: start from `basket`.

**Silhouette first**: only the body and the lid, `node tools/audit.mjs bin:0`. That already is a bin, at 6 m. **Then the parts**: pedal, feet, the lid of one of them a little open. **Then look.** Two things gave it away the first time: the lid hung 5 mm
over the rim, with daylight in between, and the open one had no underside, so that one saw through it. Both are in the profile of the lid now (`[0, .004]`). It took ten lines and three looks.

```js
bin: {
  size: [-.16, 0, -.16, .16, .57, .23],                   // how much room it takes, from here to there (or [w, h, d], round the origin). +z is its front
  shapes: 2,                                              // 0, 1: made once each, however many stand about
  dress: (r, shape) => [r.pick([0x5c605c, 0x4a4f58])],    // its colours; what is made `of(..., { tint: 1 })` takes the first
  make(k, { shape, r }) {
    const steel = k.of('powder', 0xffffff, { tint: 1, wear: 1.5, grime: .6 }), rubber = k.of('rubber', 0x35363a), wire = k.of('chrome', 0xaeb0b0);
    // up the outside, over the rim, down the inside
    k.lathe(steel, [[0, .015], [.142, .015, .004], [.1475, .03, .004], [.1475, .43, .002], [.139, .43], [.139, .1], [0, .1]]);
    // the lid, on its hinge at the back
    k.at([0, .43, -.14], [0, shape ? -.25 : 0], () => k.lathe(steel, [[0, .004], [.149, .004], [.151, 0], [.151, .012, .004], [.1, .05, .06], [0, .062]], { at: [0, 0, .14] }));
    k.tube(wire, [[-.05, .02, .13], [-.05, .018, .2, .02], [.05, .018, .2, .02], [.05, .02, .13]], .007);
    k.box(rubber, [0, .02, .2], [.07, .012, .03], { r: .004 });
    k.ring(3, () => k.drum(rubber, [0, 0, .115], .022, .016));
  },
},
```

Put it in the `craft-*.js` of its level. It is there at once, wherever `model('bin', ...)` is asked for. The rest of what a recipe can say is at the top of `crafted.js`:

- `sized: true`: it is made to the measure it is asked for (`w`, `d`, `h` in `make`). Add the sizes it comes in to `SIZES` in the test. Without it every one is as large as it is.
- `split`: what is really a row of them. Never one long model. A part may be another prop (the eighth number of it: its name). Every size and every shape there is is
  kept on the GPU by itself, with its light, and takes one of 511 places: never make to measure what comes in any length (`picture` is three
  sizes, whatever wall it hangs on), and keep a row to two or three shapes and to the sizes it really needs (the mall's shelving is made in bays of a metre and in two heights, whatever
  is asked for, `craft-shelves.js`).
- `with`: what comes with it, each a prop of its own (the screen on a desk), and if it matters which of its shapes (the sets on the display table).
- `balls`: balls that lie in or on it (`[x, y, z, across, colour, finish]`): they are not modelled but drawn by the pixel, as every ball is (materials.js), and can be knocked about with the rest of it.
- `r` must be asked for as many numbers at every level of detail: draw them before a `k.near`, never in one. The test checks.

## The kit

Everything is in metres and takes a finish first: `k.of(name, colour, { tint, wear, gloss, grime })`. The names are in `FINISHES` (`finishes.js`): plastics, painted and bare metals, woods and what passes for them,
cloths, leather, foam, card, paper, ceramic, glass. Leave the options out and it looks right: the radius of an edge is that of the material, the wear and the dirt are what is usual. A name that is misspelt is said at once. What each looks up is its grain (which way it runs, how large it is), how rough it is, and what comes out where it is rubbed.

| For | Use |
| --- | --- |
| Anything with straight sides | `box(f, at, [w, h, d], { r, corner, up, turn, side })`. `corner`: the four edges along `up` are rounder; `side`: another finish for the edge all round (plywood, a lipping) |
| An outline cut out of sheet, board or plate | `extrude(f, outline, depth, { r, holes })`; outlines: `poly(k, [[x, y, r], ...])`, `rect`, `circle` |
| Bent sheet steel | `sheet(f, [[x, y, r], ...], width, thickness)` |
| What is turned, spun or blown | `lathe(f, [[radius, y, r], ...])`, `drum` |
| Tube, wire, rail, handle, leg | `tube(f, [[x, y, z, r], ...], d, { section: [w, h, r], up, size })`: `r` is the radius of the bend there. `cable`, `coil`, `handle` |
| Moulded or pressed: casings, tubs, buttons | `loft(f, [{ y, w, d, corner, x, z }, ...], { smooth, r, wall })`: sections one over the other |
| Stuffed | `cushion(f, at, [w, h, d], { corner, edge, crown, dents, piping })` |
| Cloth | `cloth(f, at, [w, d], { solids, pins, crumpled })`: it is let fall and lies where it lands. Tell it what is there |
| Curved wood, a dished seat | make it flat inside `k.bend(([x, y, z]) => [...], radius, () => ...)`. A single strip is cheaper as a `tube` with a `section` |
| A curtain | `curtain(f, [x, y, z], width, height, { drawn, folds })`: hanging down from there, pulled together or not |
| A sheet of paper, a label round a tin, anything printed that is not flat | `page(k.of('print', paper), nu, nv, (u, v) => [x, y, z], PRINTS.letter)` |
| A stain, a smear, a wiped board, a picture painted in soft patches | `grid(..., { tint: (i, j) => 0.9 })`: a number or [r, g, b] times its colour |
| Wire baskets, grilles | `mesh(f, quad, nu, nv, d)`: far off it becomes a veil by itself |
| Pieces | `castor`, `wheel`, `screw`, `vent`, `lock`, `wad` (crumpled paper), `print(at, [w, h], PRINTS.form)` |
| Where | `lying(place, f)`: what is drawn in x and y lies flat and faces up; `side(place, f)`: it is a profile, x to the front; `at(place, [yaw, pitch, roll], f)`, `mirror`, `ring`, `row`, `near(level, f)`, `beyond(level, f)` |

An outline is seen from the front with x to the right, and is as thick behind that place as before it. A `loft` and a `lathe` run up y; inside `lying` a loft runs away from you (the back of a screen). A new shape that
several props would want belongs in the kit, not in a recipe.

## What becomes of it

- A block says which props it has and how each stands (`whole` in details.js, `PROP_FLOATS` numbers each), with the baked light there. Chunks.js asks a worker for every model nobody has made yet (`craft`): once a level, however many there are.
- `craft` runs the recipe for four levels of detail (`LODS` in kit.js: up to 3, 9 and 24 m) and works out how much light gets to every place in and round it (occlusion.js: 32 x 32 x 32 places). The shader looks that up, so
  it is dark under a seat and between drawers without a triangle spent on it, and the bottom of the same volume is the shadow on the floor.
- crafted-library.js keeps them: the triangles of all the models of a level one after another in one set of buffers (24 bytes a corner, 4 an index, that is some 30 a triangle), everything that stands about in one texture (48 bytes each), and in another a list of who is in the picture.
  A model that stands nowhere any more is given up when its room is wanted, and a level is let go of whole.
- crafted-view.js draws them: which can be seen, and how finely; what is behind a wall (seen.js), beside the lens or smaller than three pixels is not among them. **All of them are three calls, however many kinds there are** (what is solid, what is seen through, the shadows on the floor) and one in a mirror (`Many`: WEBGL_multi_draw; every model at every
  level of detail is a *part* of that call). A corner says which model it belongs to and gl_InstanceID which of them, so nothing changes between the parts, and the shader needs neither gl_DrawID nor a base instance, which phones do not have or get wrong. For a picture only the list goes up, two bytes for each, and only what changed of it.
  A few of a coarser level are drawn with the finer one where that is less work than a part of their own (`CALL`). In mirrors each is a level simpler, and only what is within 9 m is in them.
- crafted-material.js lights them, all with one shader: the baked light with its direction, the camcorder's lamp, `power`, `dark` and the haze like everything else; and a room to mirror (long lamps, a wall, a floor), which is what makes chrome chrome.
- There is room for 511 models at a time (`SLOTS` in occlusion.js), of two levels; the volumes of their light take 4 MB for every 64 of them that there are. The test says when all there are come near that.
- They stand and lie anywhere there is a block or a cube of the gym (`props`, `crafts` of what the worker sends). Not in the aircraft that comes apart, on the belts, or among the balls and pins, which are drawn by code of their own.

## What it may cost

What costs is triangles in the picture, then memory. Calls do not any more. So:

- **What there are many of must be simple from afar.** Near by there are never more than a few of anything; from 3 to 24 m there are hundreds. Five hundred cinema seats are 450,000 triangles, more than the building round them, and a bookcase of 900 from 9 m, thirteen to a block, costs more than one of 8,000 near by.
  The third and fourth numbers count: `k.beyond(2, ...)` for a plain box in place of what is on a shelf; nothing thinner than the pixel it would be.
- **Shapes: two to four. Sizes: as few as there can be.** Each shape in each size is 100 to 400 kB and 64 kB of light, and is made anew (20 ms of a worker). Colours are free (`dress`), and so is `split`, `with` and how it stands.
- **Finishes: two to five, seven at the most.** They are looked up and cost nothing by themselves, but what has more is not one thing. What is seen through (`glass`, clear plastic) is drawn over what is behind it: keep it small, and never two panes where one would do.
- **A level: 60 MB of models at the most** (the mall has 18, with 5 of light), 350,000 triangles of props in a picture on a phone.

`node tools/audit.mjs 2 --figures` ends with what is over these limits, and what the library of the level holds; `?stats=1` says the same of the picture in front of you ([tools.md](tools.md)).
