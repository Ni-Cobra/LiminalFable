# The camcorder and its operator

What the player sees is a tape: someone walked through these places holding a consumer
camcorder, and we are watching the recording played back on a deck. Nothing on screen is a clean
render, and nothing the player does moves the camera directly. This document explains how that
works and where to change it. The rules come first; the rest of the document explains
the machinery behind them. Part of the agent docs; start at [AGENTS.md](../AGENTS.md).

There are two halves:

- **The operator** (`aim.js`, `legs.js`, `handheld.js`, `kinematics.js`) turns mouse and keys
  into a body that walks, turns and holds a case, and that body places the lens.
- **The camcorder and the tape** (`post.js`, `tape.js`, `osd.js`, and for the sound
  `recording.js`) turn the rendered scene and the synthesised sound into what a cheap camera
  would record, what a worn tape would keep of it, and what a deck shows and plays back.

## The rules

The player is someone holding a camcorder, and the picture is what that camcorder recorded.
The sections after this one explain it in depth (the numbers, the order of the passes, where to
tune what).

- **The operator is never shown.** The joints below are simulated and nobody draws them: no hands, no feet, nobody in a reflection, and no mirrors to look for one in.
- **Input is a wish, never a pose.** Mouse travel moves a gaze target (`aim.js`); movement keys
  ask the legs for a pace and name a way to go (`legs.js`): a second key added or let go while
  moving bends the path round a curve (`curve`, a limited sideways force, more for a sharp turn),
  never a stop and a start, which shoved the body sideways at over 1.5 g and rolled the picture
  6–9°. Only a wish against the motion, or any change of way with the creature behind you, is a
  cut (the runners in the encounter test need it). The camera pose comes out of the body: legs → pelvis →
  spine → neck → arms → grips → case (`handheld.js`). Nothing may write the camera or the player's
  velocity directly in play (level loads, teleports, noclip and the catch wrench are the only
  exceptions).
  "Snappier" controls are a regression: small corrections still land at once, a 180° takes
  about 0.38 s, and `test/footage.test.mjs` holds those numbers at 20–144 fps.
- **One clock.** The walker, the legs and the operator advance together in substeps of at most
  1/120 s (`Player.update`). Integrate in `advance`, never once per frame, or the feel changes
  with the frame rate.
- **Joints move continuously.** Every joint is a driven spring (`Joint`) or a solved chain with fixed bone
  lengths (`bend`); a hard constraint that can let go (a foot lifting) must hand its velocity to a
  spring, not snap (see `sag`). A pop in the skeleton reaches the camera filtered, but it still
  reads as a mechanical hitch.
- **Sight goes through the lens.** The creature's sight tests and the encounter test use the
  pose about to be drawn. Keep lens travel to a few centimetres: when the lens swayed sideways,
  the estate's doorways let a runner see round a corner early and one escape became a catch.
  Standing still it must stay within half of `WIDE` (monster.js), which the footage test holds.
  During a climb the lens travels out of the hands onto the deck. Sight still follows that lens.
- **A slide turns the operator, not the view.** Going down one (`slide.js` `carry`) the gaze, the spine, the wrists and the feet all turn with it by the same angle, as if
  the room did; where they look within that is still theirs. Sitting, the lens is 0.47 m over the trough, and bends lean it.
- **The operator is never still and never the same.** The frame wanders off the gaze, more the
  harder the body works, and settles when they hold a shot; standing, they shift their weight
  every few seconds; running, the arms swing the case once a stride (harder in a chase); every
  step lands differently, a running foot sometimes catches (`stumble`, camera only: it never slows
  you), steep angles make the wrists shake, and seeing the creature makes them flinch
  (`handheld.flinch`). Variation comes from `frand` on the step count and from `vnoise`, never
  from `Math.random`, so the simulation stays deterministic for the tests.
- **The lens and the frame.** `LENS` (handheld.js): 52° vertical, 4:3. The picture plays between
  black bars on a wider screen, and so does its fade (`resize` in main.js); every camera, the
  tests' included, takes its field of view and shape from `LENS`.
- **Noise belongs to the sensor, wear to the tape.** Grain enters in linear light before gain,
  white balance and clipping (`PICKUP`), dark areas noisier than bright ones; it is never laid
  over the finished image. The tape's bandwidth is fixed in lines (576), not screen pixels, and
  its faults (`RECORD`) act on the recorded signal: streaks, blotches, dropouts, head switching,
  the hum bar, and the tracking slips and line jumps that `post.faults` times on the CPU (paused,
  the deck's own: `still`).
- **A chase breaks the tape.** Run with and knocked about, the camcorder keeps losing lock: a new
  fault every second or so, acting on the recorded signal like any other (`breaks`, `uBreak`,
  `uWear`), and its sound cutting out for up to 0.7 s at a time (`cutStep`). It all follows
  `post.fear` (the chase, from main.js), and the sound is back the moment the chase ends, so a
  catch's last scream is never cut.
- **Focus is a motor.** The autofocus (`METER`, second texel) waits until the middle of the frame
  is soft enough to notice, then drives past the subject and back; in poor light it is slower,
  overshoots and hunts in bouts. The blur follows each pixel's distance from that focus (in
  inverse metres) in `shutter`.
- **Layers in the order a tape gets them.** The camcorder's clock is written into the picture
  after the camera (`final`, `tStamp`) so it wears with the tape; the deck's words go over the
  playback (`display`, `tOsd`) and stay clean; the black bars are the screen's.
- **Paused is paused.** The tape stands still and the deck does not: nothing recorded moves, waits, fades or is heard, and on play all of it goes on from that instant
  (see "A pause" below). Nothing may ask the browser for the time but `clock.js`.
- **Discontinuities are cuts.** After `player.spawn` call `handheld.reset(player)`, and after
  any teleport or level load `post.cut()`, or the shutter blur and the iris see a jump as motion.
- **The microphone is in the case.** Handling sounds go to `master` dry (no room reverb) and
  stop (`quietHands`) whenever the simulation does: catch, level change, noclip. (Paused they are not stopped: they stand still with everything else.)
  So does the operator's panting in a chase (`pant`), which starts no breath unless the footage
  is playing and the face is out of the water.
  Footsteps take the floor under the landing shoe (its `step` event), not under the hips.
- **The sound is on the same tape.** Every sound (the voice, the body bus and the hiss after a
  catch included) goes through the camcorder's auto level and then the tape and the deck
  (`recording.js`). The auto level listens to the mic, never to the game state: walking dips it
  because footsteps are loud, not because you move. Keep the levels it leaves where they were
  measured (see below), or the per-level balance and the exit cues move with it.
- **The tape is stereo and a sound is found by ear.** What is to the left is heard on the left and goes over to the right as they turn round; how far off it is and what is in between are its loudness and
  its dullness, and neither changes with where the lens points. A sound with a place says which `way` it is (a bearing in the world, so it stays put) and how much that matters
  (`off`, falling to 0 close by, where it is all round you); one of the body has only a side (`pan`). The exit cues depend on this.

## The operator

### From input to lens

Mouse and keys are wishes, never poses:

```
mouse travel ─► aim (gaze target) ─┐
                                   ├─► spine ─► neck ─► arms ─► grips ─► case ─► lens ─► camera
keys ─► legs (ground force) ─► walker (collision) ─► pelvis ─┘
```

The walker, the legs and the operator advance together in substeps of at most 1/120 s
(`Player.update` → `advance`). Anything that integrates belongs in `advance`, or the feel changes
with the frame rate. `handheld.view(camera)` copies the lens pose to the camera once per frame,
before the creature's sight tests, so the creature reacts to the picture you actually get.

### The gaze (`aim.js`)

Mouse travel moves a gaze target by `SENSITIVITY` (0.0021 rad per count). Each axis then follows
a minimum-jerk quintic from its current angle, velocity and acceleration, and restarts whenever
more travel arrives, so a correction halfway through a turn never jerks. How long a turn takes
grows with its size:

| Turn | Gaze arrives in |
| --- | --- |
| 1° | about 0.05 s |
| 180° | about 0.34 s (the case, through the wrists, about 0.38 s) |

Pitch is limited to ±1.5 rad. `test/footage.test.mjs` holds these times at 20 to 144 fps.
Making turns faster is a regression.

### Moving: keys name a way to go (`legs.js`)

The legs belong to a 74 kg body. Keys give a pace and a way to go, and the stance foot supplies
a limited ground force that builds up over a few hundredths of a second:

| Situation | Response (1/s) | Force limit (N) |
| --- | --- | --- |
| Speeding up or cruising | 8 | 800 |
| Braking | 11 | 1040 |
| Cutting (braking while a key is held) | 15 | 1240 |
| Swimming | 6 | 840 |

During a chase, `p.boost` (1.2) scales the force on land, but not the cruising speed.

**Key combinations bend the path.** `legs.curve` handles a wish that still points roughly the
way you are moving (within about 100°), on the ground, above 0.4 m/s. Adding or letting go of a
second key then swings the path round under a sideways grip the foot can hold without sliding,
instead of stopping one motion and starting another:

- The grip is 4.6 m/s² walking and 6.2 running, rising to 15 for a sharp turn (from 34° to 80°
  off the motion). The outside foot plants for the cut and holds until the turn is done (`cut`).
- A sharp turn also slows the pace to 70% while it lasts.
- Past about 100°, or with no motion, it is the ordinary stop and start.
- **In fear there is no curve.** With the creature behind you, every change of way is a hard
  cut, as it was before. Runners in the encounter test need that to escape.

The stop and start it replaced shoved the body sideways at up to 1.6 g and rolled the picture
6 to 9°. With the curve:

| Camera roll | Stop and start | Curve |
| --- | --- | --- |
| Walking, tapping D | 6.3° | 2.5° |
| Walking, alternating A and D | 8.9° | 3.1° |
| Running, tapping D | 8.7° | 3.1° |

The cost: a quarter turn at a run takes 0.72 s and swings 2.4 m wide, against 0.53 s and 1.7 m.

### Finding the door (`doorway.js`)

A 1 m doorway leaves a 56 cm body 22 cm to spare on each side, and this body answers late. So when
the wish leads into a wall and there is an opening right beside it, `drive` turns the wish towards
the opening. It is still only a wish: the same legs push with the same limits, and the gaze never
moves.

- It looks 0.55 m ahead, plus 0.35 s of travel, for a wall met within 50° of head on.
- The opening must be at least two cells wide, clear for 1.5 m from the face of the wall, and need
  a sidestep of at most `REACH` (0.9 m) with nothing in the way. Stairs count as clear. A drop of
  more than a step does not, so it never leads anyone into a pit, off a balcony or into deep water.
- It never works against the way you lean (more than about 20° towards the other side), along a
  wall, in the air or swimming, nor at anything you can see over, such as a desk.
- For the last step it commits: it holds the line through the door until the body is past the wall,
  or the speed of the sidestep would carry it by. Turning more than 60° away, or letting go, ends it.

It works the same in a chase.

### The body (`legs.js`)

The swing foot aims ahead of the hips, probes the floor where it will land (`place`: its own
storey, finish and water depth) and plants on time. A run has a flight phase. The pelvis is held
down by the planted legs at once, because bone cannot stretch. It sinks ahead of a long step and
straightens on a spring (`sag`), so no constraint ever lets go in a single substep. Each `step`
event carries the floor under that shoe, so footsteps sound from the foot, not the hips.

A jump loads the knees and tips the trunk forward. At rest the hips dip by up to 21 cm,
at a sprint 8.5 cm. The wrists lag as the legs extend and the knees absorb the landing.
See [walkability.md](walkability.md) for the takeoff timing, range and water entry.

### Stairs, kerbs and steps (`glide.js`)

What a person carries does not go up and down with their feet. The feet are on a step at once and land on it (and are heard); the height the weight is carried at (`camFeet`) is
the floor along the way they are going, as high as the walker would stand at each place, averaged under a bell that reaches 1 m ahead and behind at a walk, 1.5 m at a run
(`LONG`). That is a function of where they are, not of time, so it lags behind nothing, is the same at any frame rate, begins and ends round a curve, and is flat to a pattern that repeats every tread.
A critically damped spring that knows how fast the slope climbs (`rate`) takes up what is left (stopping, turning, landing: `spring`, `sink`). Standing still, the legs straighten on the step they are on.
On a slope the arms also take up what the hips do (`taken`, in `level` and in the impulse of each step in handheld.js). Measured on level 0's and the baths' flights, walking up at 60 fps:

| Lens, vertically | Before | Now | On the flat |
| --- | --- | --- | --- |
| Fastest (the slope itself: 1.08 m/s) | 1.68 m/s | 1.16 | 0.32 |
| Acceleration, rms | 10.5 m/s² | 2.6 | 3.1 |
| Jerk, rms | 407 m/s³ | 80 | 141 |

The airport's metro (817 flights, two worlds; steps of 0.25 m, 4, 17 or 22 of them, bare or a stopped escalator's): 3.0 m/s² up and 3.5 down at a walk, 6.1 and 5.3 at a run, and
7.0 and 6.0 with a finger on a phone that makes its pictures unevenly, 20 to 60 a second; never over 1.5 m/s walking, where the slope is 1.35.

At a run 10.0 m/s² became 4.9 (7.0 on the flat), and a single step of half a metre at a walk goes from 65 m/s² at worst to 9.5. `test/getup.test.mjs` holds this at 20 to 144 fps.

### Up onto things (`getup.js`)

`GetUp.prepare` looks at the whole way (`look`, `plan`) before it takes the body, and `advance` finishes it whatever the keys do; what can be reached is in [walkability.md](walkability.md).

| Over the feet | How | Takes, about |
| --- | --- | --- |
| up to 0.75 m | one big step, a hand on the thigh | 0.6 s |
| up to 1.1 m | a hand on the edge, a knee, up; the case in the other hand dips 30 cm and tips 7° | 1.1 s |
| up to 1.5 m | the case is set down on it (`case`, held like the one at the edge of a pool: `rest`, `planPickup`), both hands push, a pause half way, a knee, and it is picked up again | 1.9 s |
| over something thin | the same, and down the other side | 0.5 to 0.9 s more |

Each differs by up to 20% from the last, and in fear takes two thirds of that and is rougher. Running, they carry on up to it before they begin (`'soon'`). It reports `reach`, `edge`, `toe`, `drag`,
`effort`, `knee` (`quiet`), `step`, and `setDown` (`bare`) and `pickUp`. Hands and knees are only heard and felt.

### Leaving the pool

`Player.grab` commits to a landing and `climbOut` advances the reach, pull and recovery on the
same clock as the body. On a dry edge the operator sets the recorder on the tile 0.34 s into
the climb. The lens sits 11.5 cm above the tile, facing inland. A brief rebound settles and
the hands brace on the edge. Gaze can turn while the case stays put. The last kick at
0.74 s sends a wave back across the pool.

`Handheld.planPickup` uses the operator's salt and pickup count to choose the leading hand,
the timing of each grip and how far the wrists will turn. The first hand lifts a corner
0.97–1.08 s into the climb. The second catches the weight 70–160 ms later. In `liftCase`
a spring takes the unequal load and rolls back as the grip settles. Sometimes the grip
slips during the lift and the lens dips. The knees finish straightening at 1.63 s on
every climb so the time to start running again stays consistent.

The water in their clothes is `soaked.js`: two hands slapping wet tile, a grunt, wet cloth dragged over the edge and a knee; a sheet of water and a stream on either side; then drops, fifteen a second at first and
fewer and fewer for some ten seconds; and shoes that squelch for a dozen steps, less each time. A ladder has it fall into the water, and walking up steps out of it a rush for every quarter of them that comes out (`drain`).
`Player.soak` says how deep they were in it (`v`) and which steps are `soggy`. Only measured, never heard by whoever wrote it: over the edge is 5 dB louder than walking on wet tile for a second, a ladder about as loud, stairs 2 dB less.

`audio.setDown`, `kick` and `pickUp` follow the shell knock, kick and grip. The second
contact and any slip use the same timing as the hands. If caught, `release` starts with the actual
orientation of the recorder, including when it is on the tile.

### How a tape begins (`opening.js`)

A tape does not start with somebody standing there. `Player.begin(kind)` puts an `Opening` in
`player.opening`, which `Handheld.update` treats like the case resting at the edge of a pool: the same
grip (`planPickup`), lift (`liftCase`) and pose (`caseAngles`), with a `pitch`, `roll` and height
(`high`) of its own.

| Tape | How it begins |
| --- | --- |
| The first | The camcorder lies on the floor within reach, either tilted up on its strap (`upright`) or right over on its side (`side`), looking along the floor at a wall a few metres off where there is one. This is also the picture behind the deck's page before PLAY. After 1.6 to 2.7 s somebody bends down to it, lifts it, breathes in and looks up |
| After a catch | In a hurry and out of breath: snatched off the floor within half a second (`dropped`), or already in a hand by the hip, filming the floor, and coming up (`carried`) |
| Another level, by the way out or skipped to | As it was: no opening. Nor when the start is a fall (the baths), nor with `?debug=1` (see [tools.md](tools.md)) |

- **Every wish counts.** The mouse turns the gaze from the first moment, and the case comes up to
  wherever they look by then. Any key, or more than `TRAVEL` of the mouse, brings the hands at once
  and hurries them (`HURRY`). The feet go as soon as the case is more than half way up (`FREE`), under
  about a second after the key; `carried`, they are free all along. Space only gets
  them moving: it is not a jump until it is pressed again.
- **Never in anything.** `place` leaves the case only where the floor is flat, dry and empty round it,
  with a clear way up to the eyes. Most props that lie about are not in the collision field, so
  main.js has instances.js collect the parts drawn near the start as the blocks arrive
  (`instances.near`, `partsNear`). With nowhere to put it, the tape begins `carried`, which stays
  inside the operator's own circle. Once the feet are free the lens is inside it too.
- **The picture.** The heads find the recording under one tracking slip. While the case is handled
  (`stir` → `post.stir` → `uStir` in `METER`) the autofocus is slow and hunts, whatever the light;
  the exposure settles by itself as the view changes.
- **The sound.** `crouch` (cloth, a knee on that floor, fingers on the case), `pickUp`, and `sigh`
  (one calm breath, before looking up). In a hurry it is `pickUp`'s hard breath, and the operator's
  `effort` starts high, so the breathing and the unsteady hands of a run fade out under the first seconds.

It all varies with `salt` and the number of tapes begun, not `Math.random`.

### Climbing (`climb.js`, `solid.js`, `holds.js`)

**You hold on for exactly as long as you hold Space.** In front of holds it takes hold of them instead of jumping, also out
of the air. On the wall forward is up, back is down, left and right along; with none of them you hang there. As long as the same
keys are held the operator carries on the way they were going, round every corner: up a wall, out along the roof over it,
up over its lip. On a roof a new press goes the way they look. Up a wall goes at about 0.85 m/s, twice that with Shift (`PACE`,
`HURRY`); a roof is about 30% slower.

- **Letting go** (`leave`) is immediate and keeps the momentum. Nothing else ends a hold: only getting over the top and coming down
  onto a floor (`stand`). Where the wall runs out they stop. Where no key can move them any more but there is a floor under their feet (`jam`), they stand on it. Don't add a way for the game to let go for them.
- **Over the edge** (`getOver`): Space up before the weight is on the edge (`OVER`, about half way) drops them back down the wall;
  after that they are up whatever the key does.
- **The press that got them to a floor is spent** (`spent`): held on, it neither jumps nor takes the next wall. So is one that kept them
  afloat. One still down from a jump is not: it takes the wall they fly, fall or walk into.
- **Out of the air** both hands go for it, and until the first is on it they go on falling (`hung`). Two arms stop a fall at
  `ARREST` (35 m/s²), sliding down the wall meanwhile, and only one slower than `CATCH` (10 m/s, a drop of 5 m); a press in a faster one is a slap at the wall (`slip`).
  Hands that have just let go need `AGAIN` (0.18 s) before they can take hold again.
- **After a pause** (or when the window loses the keyboard) they hang on for `RESUME` (1.5 s), so the key can be found again (`wait`, called by main.js).
- **On a touch screen** `keys.climb` stands for Space: a finger anywhere on the arrows, so sliding across their middle is not letting go. It takes a wall it walks them into for a quarter of a second (head on, or up to 40 degrees off: they slide along it then, but it counts), and nothing it only brushes past.

- **Ladders** (the baths) are the same thing with rungs for holds, and only go up and down: the body squares itself to them, whichever way they look, and left and right do nothing.
  Swimming into one takes hold of it, with the Space that kept them afloat (`haul`: the water runs off them); climbing down into deep water they are swimming again as soon as
  they are as deep as they float. At the top a press of Space on the way to the edge, or looking over it, turns them round and puts them on it (`above`, `goDown`, about 1.1 s) instead of
  jumping; on a touch screen walking to the edge there does. Events carry `steel`, for the sound.

**The surface is exact.** `solid.js` gathers the real faces round the body (`Near`): those of the climbing gym (`rock.js`),
which the mesher draws too, and the sides of the cells in rooms. The chest keeps `OUT` (0.42 m) off whatever is nearest.
The way off the surface (`N`) is a blend of the faces near the chest, head and hips, so where two walls meet the body
turns from one onto the other; the way they are going (`go`) and the way their body lies (`b`) are carried round with it.
The chest, head and hips are pushed out of every face, and the lens never comes nearer to one than 10 cm (`clearLens`).
Anything new that moves the body on a wall must go through the same push.

There is no climbing cycle. `Climber` hangs a body from four limbs, each on a hold that is really there:

- **Who moves.** The limb left furthest behind goes next, two at once in a hurry. Never both hands or both feet, and rarely a hand and the foot on the same side.
- **Where to.** `reach` looks at the holds round the place that limb would like to be, a little ahead in the direction of travel, and weighs
  distance, how good the hold is and what the other limbs are on. A hand goes
  a long way for a real hold (up to 0.7 m from where it would like to be), and stays on a good one until the arm is nearly out when there is only bare wall ahead. Where even that finds nothing, a palm or a shoe is pressed on the wall.
- **The body** surges and leans with each move, is drawn in against the wall by a hand at the end of its reach (`stretch`), and is pulled back when an arm or a leg is at full length. No limb ever stretches.
- **Uneven on purpose.** The length, height and time of each reach vary, a hand sometimes has to feel for the hold again, a foot sometimes
  cuts loose (a small drop, never a fall), forearms tire on bad holds (`pump`) and shake, and someone who stops hangs there and shakes out one hand, then the other.
- **The top** (`getOver`). Where there is room to stand over an edge: a push that nearly runs out half way, a knee, and up.

Meanwhile the camcorder hangs on its strap by the shoulder (`tuck` in handheld.js). It still looks where you look, but both hands
are busy, so every reach, slip and pull goes straight into the picture. `climb.js` reports `grab`,
`hold`, `scuff`, `slip`, `mantle`, `knee` and `letGo` for the sound.

**Landing** (`Player.land`). Anything harder than a jump down of a metre (`HARD`) goes into the knees: the eyes go down with it (`FOLD`, up to about
half a metre) and come up again, slower the further the fall was, the case is thrown down and round, and the legs carry little until it
is shaken off (`sink`, 0 to 1 at a drop of 15 m, `RECOVER` a second). In the sound: the knees, both hands on the floor and the
breath knocked out (`audio.land`), after the air on the way down (`rush.js`). It never hurts them.

### What makes the operator vary (`handheld.js`, `legs.js`, `climb.js`)

The operator is never still and never the same twice. Each behaviour responds to what the
player is doing:

| Behaviour | When | What it does |
| --- | --- | --- |
| Holding the shot | Standing, not turning | `hold` builds over a couple of seconds; the frame settles |
| Drift off the gaze | Always | The frame wanders off where you look on slow noise (about 0.2 and 0.5 Hz). It drifts more walking, much more running, out of breath and when shaken, and less once the shot is held |
| Weight shifts | Standing still | Every 3 to 10 s the operator rests on one foot, then the other: the pelvis moves a centimetre or so (`weight` → `legs.lean`), and the frame banks a little with it |
| Stride swing | Running | The arms pump and drag the case across the line of travel once a stride, up to about 1.8° of yaw and 2.4° of roll in a chase |
| Uneven steps | Every step | Step force varies by ±20%, one step in eight lands heavy (×1.3), and the trunk and case take each one a little differently (`odd`, `twist`) |
| Stumbles | Running | A foot sometimes catches: 2.5% of running steps, up to 7.5% in a chase, and 4% more on a stair. It is a lurch of the camera only and never slows you |
| Wrist strain | Looking steeply up or down | Tremor grows with the square of pitch |
| Flinch | The creature is first seen | The body jerks back and the hands come up (`flinch`, called from main.js and from the encounter test) |
| Fear shake | During a chase, at a hard jolt | `shake` from main.js adds tremor and loosens the frame |

**Variation is deterministic.** Per-step variation comes from `frand(n, stepCount, salt)` and
continuous wander from `vnoise(time)`, never from `Math.random`, so the tests replay exactly.
`salt` is drawn once per operator, so each session walks a little differently.

**While carried, the lens stays close.** On foot it sits within 4.8 cm sideways and about 11 cm ahead of the player's
centre. The creature's sight tests treat anything within `WIDE` (6 cm, monster.js) of the lens
as seen. Standing still, the lens must stray less than `WIDE / 2`, and the footage test checks
that over 40 s. When the lens used to sway further, a runner could see round the estate's door
jambs early, and one escape turned into a catch.

## The camcorder and the tape

### The order of the passes (`post.js`)

The picture goes through the chain in the order a real tape would get it:

1. **Scene** into a floating-point target of 4 bytes a pixel (`light` in post.js: R11F_G11F_B10F) with 4× MSAA and a depth texture. How fine it is goes by what the device manages (`setScale`, pace.js), on a phone never more
   than the tape's 576 lines; everything after step 4 is always the same size.
2. **Bloom**: a bright pass and a separable blur at quarter resolution, and one row with the brightness of each column in it, for the smear of the CCD.
3. **Contact shading** from depth at half resolution.
4. **Meter** (`METER`, a 2×1 ping-pong target): exposure, white balance and the autofocus.
5. **Camera** (`final`, rendered at 576 lines, 768 samples wide):
    1. the rush of water across the glass at entry (`uWash`, up to 0.22 s depending on
       dive speed), refraction and softening from water on the glass (`wetLens`)
       and lens distortion that breathes with focus
    2. shutter blur and depth of field;
    3. contact shading, bloom, CCD smear, and the fear fringe;
    4. the underwater tint and the vignette;
    5. sensor noise before gain (`PICKUP`), then exposure and white balance;
    6. the picture dimming during a chase,
    7. video transfer with knee and clip, then the transition fade (`uFade`),
    8. the camcorder's clock written in (`tStamp`);
    9. a little of the previous field kept in still areas.
6. **Tape** (`RECORD`): the worn long-play tape and its faults.
7. **Deck** (`display`): its words, page of controls and arrows over the playback (`tOsd`), clean.
8. **Screen**: the black bars round the 4:3 picture (`resize` in main.js).

A negative `uFade` takes the signal towards black, a positive one towards white.
The clock and the tape noise remain visible even at the brightest point of the
dive and during the fade into the next level.

With the debug server, **V** offers a clean inspection view after step 1. It displays the
scene with simple tone mapping. Switching back clears the camera history.

Call `post.cut()` after any teleport or level load, or the shutter blur and the meter treat the
jump as motion (it also drops any chase fault still running, so none carries into the next tape).

### The lamp (`lamp.js`, `uLamp`)

The camcorder has a small light on top. It switches itself: on after 0.7 s somewhere darker than
`LAMP.on`, off after 1.6 s of more than `LAMP.off`, with a click of its relay (`audio.lamp`). It goes
by the baked light of the cells within a metre of the operator and up to 5 m ahead (`brightness`),
not by the picture, which the lamp itself lights. Deep water counts as dark, the white of the
baths' way out as light, and where a happening has put the lights out (`Happenings.power`) it is as dark as it looks. About a third of each level is dark enough (see the power cuts in
[world-model.md](world-model.md)).

The beam sits 7 cm over the lens and points where it does, so its shadows would hide behind what
casts them, and none are drawn. It is warm and narrow: a pool of light about 40° across in the
middle of the 66° frame, hot in the centre, with barely a glimmer round it, gone by 32 m. You see
what you point it at. The world, water and prop shaders add it to the baked light
(`LAMP` in materials.js). The darkness the creature carries swallows it, and the creature stays black
in it. In a chase it does not wait: under `LAMP.hunted` it is at full strength in the same frame, it stays on until the chase is over whatever the lights do, and it is
`LAMP.run` times as strong and thrown wider and further round (`uLampWide`; no more of a glare on a wall close by, but several times as much light eight metres off), bright enough to run by with the whole building dark.

### The lens

`LENS` in `handheld.js` sets 52° vertical at 4:3, which is about 66° horizontal: a consumer
camcorder at the wide end of its zoom with a cheap wide converter on the front. It used to be
72° vertical across the whole window, about 104° horizontal on a 16:9 screen, which looked like
a game camera. The picture plays between black bars, and so does the fade. Every camera,
including the tests' cameras, takes its field of view and shape from `LENS`, so that one
constant changes it everywhere. During a chase the lens widens by 3°, or by 7° above 4 m/s.

Barrel distortion is fixed at `.066·r² − .034`. The picture also magnifies slightly
(`.005 × focus`) as the lens focuses closer, so it breathes as the autofocus works.

### Water on the glass (`lens-water.js`, `wetLens`)

A dive rinses the lens. On surfacing, a sheet drains from the top down over 1.2 s,
leaving 270–310 beads of different sizes. Pockets of water on the rim feed the
same paths for another 2.6–3.1 s. Pulling up onto a dry edge throws a smaller sheet
and 145–175 more drops onto the same glass, up to 420 at once. The rim drips for
another 1.65–2.15 s. A stroke can flick a little spray onto the side of the lens
nearest the hand.

`Player.advance` passes the new events and the pose of the case to `player.glass`.
At 60 Hz, gravity pulls along the glass according to its pitch and roll. The smaller
beads cling until a jolt or a passing drop frees them. Larger ones take up water
as they run, stretch into tails and leave smaller beads behind. While the camcorder
rests on the deck, turning the operator's head cannot shake a drop loose. Setting
the case down jolts the water, and the next tug depends on how securely the operator
picks it up. Mist fades over 6 s. Beads last about 3–8 s unless collected or shed
sooner. Fine spray dries first, and a bead splitting off a running drop inherits
at most the remaining lifetime of its parent.

For each wet frame, `paint` writes a 384 × 288 texture. Red holds the thickness of
the water and green marks the tracks cleared through the mist. `wetLens` bends the
view according to the slope of the water. Drops soften the focus and catch reflections
of the room, while condensation spreads light most near the rim. The clock goes on
afterwards, so it stays legible. The debug **V** view skips these effects.

### Autofocus and depth of field (`METER`, `shutter`)

Focus is a motor, worked in dioptres (inverse metres), clamped between 0.04 and 3:

- **What it wants.** The meter reads depth on a 5×5 grid over the middle of the frame and
  leans toward the nearest thing there: `mix(mean, nearest, .35)`, between 0.08 and 2.5 D
  (12.5 m to 0.4 m).
- **When it moves.** It does nothing while the subject stays sharp enough. It sets a new mark
  only when what it wants moves more than `0.1 + 0.12 × mark` dioptres from the last one, so
  small head movements do not make it pump.
- **How it moves.** A spring drives the lens to the mark: brisk and slightly underdamped in
  good light (ω 10, ζ 0.42), so it overshoots a little and comes back. As the light fails (the
  meter's average level going from 2⁻³·⁵ down to 2⁻⁶·⁵) it becomes slow and loose (ω 3.8,
  ζ 0.22), overshoots more, and hunts round the mark in bouts, because contrast detection cannot
  tell sharp from soft without light. Picked up at the beginning of a tape (`uStir`), it does the same.
- **The blur.** Each pixel blurs by how far its own distance is from the focus, in dioptres:
  `0.5 + min(9, 5.5 × error)` tape samples, spread over 12 golden-spiral taps that share the
  shutter's reprojected motion. With the lens focused at 1 m, a wall at 3 m is about 4 samples
  soft and a room 30 m away about 6. The limit, 9.5, takes a near subject against a far one.

Texel 0 holds white balance, exposure and focus. Texel 1 holds the motor's speed and the mark.

### Exposure, white balance, transfer

Exposure reads a centre-weighted average of the scene and makes up less than half the
difference to its target level, by at most 0.72 stops down or 0.62 up, so black rooms stay
dark. It closes quickly when the scene brightens (5/s) and opens slowly (1.65/s). White balance
corrects only a fifth of the colour cast, within limits, and slowly (0.74/s), so coloured light
keeps its stain. The transfer clamps black, rolls highlights off at a knee and clips.

### Sensor noise (`PICKUP`)

Grain belongs to the sensor: photon noise grows with the light, read noise is constant, and both
enter in linear light **before** gain, white balance and clipping. Dark rooms, where the gain is
high, come out noisier than bright ones. Rows are read one field apart (50 fields a second), so
the noise is interlaced. Grain is never laid over the finished image.

### The worn tape (`RECORD`)

The tape works in samples of a 576-line picture, whatever the screen resolution, so a 4K
display looks exactly as bad as a laptop.

| Fault | What you see |
| --- | --- |
| Luma bandwidth | A soft picture, about 200 lines of detail |
| Peaking | A bright rim on hard edges and a faint echo 9 samples late |
| Chroma | Colour 6 samples late, smeared about 20 samples along the line, a little desaturated, its hue drifting with the timing |
| Cross-colour | Rainbow speckle on fine detail |
| Colour noise | Blotches of colour smeared along the lines |
| Luma noise | Short streaks along each line, worst in the dark |
| Line timing | Lines wobble sideways together (weave), the picture sways slowly, the top curls |
| Head switching | The bottom 10 or so lines pull hard sideways and fill with noise |
| Level | Brightness pumps from field to field, in slow lighter and darker bands, under a soft hum bar rolling up the picture |
| Dropouts | A few times a second, a speck of missing oxide takes out a run of one line |
| Blanking | Ragged black edges left and right, following the timing |
| Black level | Lifted and slightly blue, as played-back black always is |

Two faults are timed on the CPU (`post.faults`), because they are events rather than texture:

- **Tracking slips.** The first comes 20 to 60 s in, then one every 12 to 62 s. For 0.4 to
  2.6 s a band 6 to 36 lines tall tears the lines inside it and drifts up or down the picture
  (`uTrack`: centre, strength, height). Dropouts are more frequent inside it.
- **Line jumps.** A field jumps a line up or down, about once every four seconds (`uJump`).

These use `Math.random`. They only affect the picture, never the simulation, so the tests do not
need them to replay.

**A chase.** While the creature chases you, main.js sets `post.fear` (its `panic`, 0 otherwise or
once you are caught). The camcorder, run with and knocked about, keeps losing lock (`breaks`,
numbers in `BREAK`). The first fault comes 0.4 to 1.4 s in, then one every 0.35 to 2.2 s
(divided by `fear`), each one of these:

| Fault | Share | What you see |
| --- | --- | --- |
| Torn band | 38% | A tracking slip (`track`) at its worst: 0.15 to 0.9 s, 12 to 112 lines tall, up to 1.5 strong (the sound's warble is capped at 1) |
| Flagging | 26% | Horizontal lock lost (`uBreak.x`): for 0.05 to 0.4 s every line tears sideways, in slabs 6 to 36 lines tall and each line a little its own way, by up to 34 samples, a new pattern every field |
| Snow | 20% | Nothing reaching the heads (`uBreak.y`): for 0.06 to 0.35 s the picture is snow, a few lines still holding a ghost of it; the colour comes back 0.2 to 1.2 s after the picture does, and the sound cuts out with it (`post.lost`) |
| All at once | 16% | Snow, flagging, a tall torn band and the colour gone |

One in eight also kills the colour for 0.2 to 1.2 s (`uBreak.z`), and half come with a jump of 2
to 8 lines; ordinary line jumps come 13 times as often, up to 4 lines. Between the faults the
whole tape is worse (`uWear`, following `fear`): weave and sway, the curl at the top, streaks and
colour noise, level pumping, dropouts, and taller head switching. Over a chase at its height
about two frames in five carry a fault, most often only the colour gone.

### A pause (`clock.js`, `deck.js`, `hold` in main.js)

There are two clocks. **The footage's** (`footage`, clock.js) goes on by `dt` once a frame; everything in the world is given that `dt`, the shaders its `time`, and what has to
happen some time later is asked of `footage.later`. **The room's** (`wall()`) is the deck's and whatever looks after the machine, and never stops. No other file asks a browser for the
time or a timer: the footage test looks for it, and has the list of who may use `wall()`, each with its reason.

Paused (`state.mode` is `menu` and there is footage on the tape), `frame` does not run the footage with a `dt` of nothing: it does not run it. `hold` lets the machine go on (blocks that were asked
for, the next level being made ready) and gives the rest to the deck:

- **The picture** is the last one the camcorder made (`post.lastSignal`), played again by `post.still`: the bar of noise wavers, a line jumps now and then, and in the first tenth of a second
  the picture hangs over to one side as the drum finds it. The tape's own faults of that moment (`glitch`, `broken`) wait. The scene is not drawn at all, so a pause also rests a phone.
- **The sound.** The whole graph belongs to the footage and its AudioContext is put to sleep, reverb tails, delay lines, scheduled notes and all; on play it wakes in the same sample. The heads
  come off first and go down last (`heads`, `LIFT`: 4 ms), so there is no click: measured in Chromium, the biggest step at a pause and at the play after it was smaller than those of the sound
  itself. While it sleeps `audio.awake` is false and nothing can be begun.
- **The deck's button** (`deck.js`) has an AudioContext of its own, which sleeps too, 2 s after nobody pressed anything (or after its motor has run).
- **On the way to another level** the next one is made ready, and they get there when it plays again (`prepare`). Only the deck itself changes a still picture: skipping to another level while paused
  (`state.winding`), or a page that begins again on a tape that was cut off. Then the footage is drawn for `CUE` seconds with a `dt` of nothing, until all of the place is there.
- **A hidden page or a telephone** put both contexts to sleep; paused, nothing but PLAY wakes the recording.

`test/play.mjs --mischief` pauses in ordinary moments, between levels, going down ways out and in the aircraft, hides the page, rings the telephone and turns the phone meanwhile, and holds everything there is
(`test/lib/still.mjs`) and every change to the sound against what it was.

### The words on the picture (`osd.js`)

Two layers, both drawn with a 5×7 pixel font into 768×576 canvases. Red marks the letters and
green their dark edge, blue how far the picture under them is dimmed; the shader picks the colours.

- **The camcorder's clock**, bottom right, on two lines: `9:41:07 PM` and `DEC. 31 1997`. The
  camcorder writes it into the picture before it goes to tape (`final`), so it softens, bleeds
  and tears with everything else. Its strokes are bold with a wide dark edge, since thin ones
  would not survive. Each world is its own night, from its seed (`night`): a date between 1994
  and 1999, starting between 8 pm and 4 am. The clock runs with the footage (`state.played`),
  so it stops while paused and rolls over midnight.
- **The deck's words**, top left, laid over the playback (`display`) and so perfectly clean:
  `PLAY ▶` for 4 s when the tape starts or resumes, `PAUSE ❚❚` for as long as it is paused, and
  `ERROR` for 0.5 s (then `PLAY ▶` again) when a pause is refused in a chase. Every press makes
  the deck's button sound (`deck.js`, not on the tape). While
  paused, a bar of tracking noise stands across the upper part of the still frame, as on a real
  deck. Before the tape first plays, and 0.4 s into a pause, the deck dims the picture and shows
  its page of controls (`CONTROLS`: keyboard and mouse, or the touch version), with `CLICK` or
  `TAP` blinking under it once it can start. On a touch screen it also draws the four arrows at
  the bottom left (`PAD`, the held ones brighter) while playing, and a faint pause mark top left
  where a tap pauses. Top right there is a faint fast-forward mark (`FF`), except on the last level:
  a tap there goes to the next level through black, with `FF ▶▶` up until it is there, or is refused with
  `ERROR` in a chase, like a pause. The deck's timing (the page's delay, the blink) runs on real seconds.

This is the only text on the picture while it plays. Where a tape ends the deck writes the little more below. Design principle 1 in AGENTS.md allows
exactly these and nothing more.

### Where a tape ends (`ending.js`, `deck-picture.js`, `post.deck`)

After the last of the game, and after a catch, there is no camcorder any more: the scene is not drawn, and the deck's picture is made by a pass of its
own (`DECK` in deck-picture.js) that writes a signal as the camera does, so it goes through the same tape (`RECORD`: grain, torn lines, the head switch
at the bottom) and under the same deck letters, which there do not stand quite still (`uUnsteady`). `Ending` (pure, on the footage's seconds) says
what is asked of it.

- **The end** (`END`): 2.4 s of the white with the clock standing in it, then the recording stops (every recorded sound and the tape's hiss with it:
  `ceased`): the last picture tears, rolls and drops into the snow of a tape with nothing on it, then the deck's blue, a little unsteady, with dirt lines
  and a wandering tracking band. `THANK YOU FOR PLAYING` comes on there by itself, the date and time the footage stopped at under it and the deck's
  count of the tape top right. Then `STOP ■`, and `<<`: the count runs back to nothing and the picture races backwards through small frames kept while it
  was recorded (`Kept`: one every few seconds of play, the last five of each level, in an atlas, `post.keep`), newest first. It clicks, and stays. A
  key, a click or a tap is then the first tape again, in another world (`begin` in main.js). The deck's button, motor and brake are its own sound (`deck.js`).
- **After a catch** (`CARD`): the same, in under a second: the picture tears, snow, the blue, `■ FOOTAGE 01 ENDS HERE` and the footage's length, and
  after 1.6 s `NEXT FOOTAGE` in a box. Anything pressed from then on is the next tape, which has been loading all along.

### The sound on the tape (`recording.js`)

The microphone itself (EQ, preamp, handling noise, the camcorder's own motor and hiss) is built
in `audio.js`. What happens after it:

```
source ─► Place (left, right) ─► dry ─► master ─► mic EQ ─► mic (ALC gain) ─► preamp ─► muffle ─►
      └─► send (no side) ─► room (wide) ─┘   └─► ear (analyser) ─► record() ─► alcStep ─┘
      ─► compressor ─► Tape (two channels) ─► heads ─► speakers          body bus ─► compressor
```

- **Left and right (`Place`, `SIDE`).** An equal-power panner, set from the sine of the angle between where the lens points and where the sound is (`side` in audio.js: `way` and `off`). Straight to one side
  the other ear still has it, 18 dB down. No HRTF: it costs many times as much and the tape would keep little of it, so ahead and behind sound alike, and turning tells them
  apart. It is continuous: what goes on (the exit cue, the creature, falling water, `RoomTone`) is aimed every frame, and so is every one-shot that has a bearing until it is over (`spots`, `turn`), with a time constant of 15 to 25 ms.
- **What is all round.** The air of a level is made of `wide` noise (another stretch of it in either ear); the echoes are two impulse responses with nothing in common, fed with a mono send taken before the panner, so a room answers from
  everywhere. Hums and the operator's own sounds are in the middle. Every bus from `dry` on has two channels whatever comes in: a filter that went from one to two and back would click.

- **The auto level (`ALC`, `alcStep`).** Feed-forward from the RMS the analyser `ear` hears
  before the gain, once a frame (`audio.record`, called from main.js after `post.render`). It
  takes out half of any change in level from `ref`, clamps within 45 ms (attack), holds for 0.7 s
  after the last moment it was too loud (judged before the clamp to its range, so a long scream
  keeps it held), then creeps back up (2.4 s). The range is −5 dB to +5 dB. It holds while caught or finished, or the silence would wind it all the way up.
  It replaced a guess from the operator's motion. That guess was right in spirit, and the real
  one gives the same walking dip.
- **What it was tuned against.** Measured headlessly at the mic (RMS over 43 ms): rooms near
  −22 dB on levels 0 and 1 and −29 dB in the mall and on the estate (the sports centre has not been measured); a footstep 3 to 5 dB over the room; the scream
  near −4 dB. So a lit office stays near unity, the quieter levels come up 2 to 3 dB, and a scream
  takes everything down about 5 dB, holds, and lets the room creep back. At the speakers
  the rooms come out within about 1.5 dB of what they were on the mono tape there was for a while (the analyser hears both channels as one, and reads wide air 1 dB lower). The
  scream peaks about 2 dB lower on average, because the tape squashes and dulls it (it varies by
  ±1.5 dB from scream to scream anyway): `DECK.drive` is the knob if it needs to be louder.
- **The tape (`Tape`, `DECK`).** Two channels past the same heads: they waver, slip, drop out and saturate alike, and only the hiss is each its own. One auto level rides both, so nothing moves sideways when it works. In order: saturation, soft but
  audible on anything loud and slightly asymmetric (unity gain for small signals, about 6 dB
  squashed at full scale); the transport, a delay line whose length wanders, which bends the
  pitch: slow random wow plus a 0.55 Hz eccentric reel (about 0.4%), fast random flutter plus
  the capstan at 7.9 Hz (about 0.15%), and scrape flutter near 80 Hz that puts a grain on
  anything held; the tape's and deck's own noise (`floor`), joined after the transport: hiss,
  and the deck's hum at 50 Hz with a little buzz at 150 and 250; the replay band (high-pass
  55 Hz, a +3 dB head bump at 100 Hz, a +3.5 dB boxy middle at 1.5 kHz, two low-passes at 5 and
  6.2 kHz); and the loss and level stages that dropouts and slips close.
- **Faults.** Every 4 to 24 s a dropout: 25 to 145 ms of sound dull and down 4 to 14 dB. While
  the picture's tracking slips (`post.slip`, the strength `faults` gives the torn band), the
  tape is stretched under the head: the pitch sags by up to about 1% and comes back, the top end
  closes, flutter grows fivefold and the level flickers. At the end of the footage they fade with the rest.
- **A chase's cuts (`cutStep`, `DECK.cuts`, `DECK.cut`).** While it chases you (the `chase`
  main.js passes to `audio.record`), the camcorder's sound cuts out every 0.5 to 3.2 s for 0.05
  to 0.7 s (mostly short: the median is about 0.22 s), and whenever the picture is lost to snow,
  never longer than 0.7 s at a stretch. About one second in seven of a chase is silent. The
  `gate` closes on what the camcorder recorded, after the transport; the deck's hiss and hum run
  on under it (measured headlessly at the output: from about −23 dB down to −54). It reopens the
  moment the chase is over.
- **The operator's breath (`audio.pant`).** In a chase you hear the operator panting at the mic,
  dry like the handling and dull: everything of it goes through `lungs` (a low-pass at 1.3 kHz,
  as from a mouth beside the case rather than in front of the mic, and +4 dB below 250 Hz, the
  boom of a mic held that close). Each breath is pink noise, part of it straight through and part
  through three broad resonances (white noise through narrow ones sounded like hiss, not
  breath), under an envelope that is never quite smooth. In through the mouth: resonances that
  rise as the mouth narrows, swelling and cut off short at the top; in two or three catches and
  trembling at 8 to 13 Hz when it is close. Then out in a hard "hah": lower resonances, falling
  a little, a fast attack and a decay; now and then a little voice under it at 140 to 190 Hz;
  often blowing on the mic, a low thump. The rate, in
  breaths a second, is `0.3 + 0.42·fear + 0.3·near + 0.25·effort` (about 1.3 flat out with it
  close, 0.75 standing still), each breath ±12%. `fear` follows `monster.panic` up fast and down
  slowly (0.12/s), so the breathing settles over half a minute once it has gone; the after-run
  breath in `handling` fades out under it. Measured headlessly at the mic, breaths peak near
  −14.5 to −15 dB (90% under −18), against rooms near −22 and the scream near −4, a little under
  the heartbeat it replaced (−14): the auto level dips only on the loudest. It starts no breath
  while you swim or are under (the swimmer's breaths and the held breath take over),
  caught or after the end.
- **Keep it in range.** The low end still has to carry the pit's drone (36.7 Hz, with partials
  at 55, 73 and 78 Hz), which is why the band starts at 55 Hz with a head bump rather than at a
  real linear track's 100 Hz.

These use `Math.random`; they never touch the simulation.

### The cost of the sound

The game is played on phones, where the audio thread shares a few fast cores with the picture and the workers. When it is late, the sound breaks up.

- **Half the samples.** The tape keeps nothing over 6 kHz, so the context runs at 24 kHz (`RATE`). Noise and reverbs are made at 48 kHz and halved
  (`makeNoise`, `reverb`), so that every band is as loud as it would be there. A phone also asks for 45 ms of slack (`SLACK`), and for twice
  that from the next level on if there were gaps all the same.
- **Nothing runs that nobody hears.** Something mostly silent goes through a `Valve` (recording.js), which takes it off the graph once it has been shut for a moment: the
  creature's whole voice, the way out from too far off, falling water, the second echoes, a slide, wind. Never start anything that ends by itself behind a valve that is shut: it would never end.
- **Make filters with `filter`** (k-rate) and move things with `glide`, which schedules nothing if the parameter is on its way there already. After
  `cancelScheduledValues` use `loosen`. A filter that moves at every sample costs several times one that does not.
- **One-shots** go through `burst`, `tone` or `held`; `once` takes them apart when they end. `vital: true` is for what may never be left out.
- **Ready before the first tap.** `build` runs once the first level is there and leaves the context asleep; the tap only wakes it. While it is asleep (`awake`) nothing is scheduled.
- **It comes back** (`wake`, `watch`): after a call, another tab or a locked screen, at the next touch or by itself. A clock that stands still, a closed context or a
  mic that hears no number at all has everything made again (`rebuild`). A page nobody sees is silent.
- **Too much for the machine** (`shed`): `watch` counts gaps, by the browser's own figures if it has them, else by how far the audio clock falls behind the one on the wall. Two within ten seconds
  raise `strain`: first the second echoes and half of whatever comes by the dozen go, then far-off events, rooms and music, then the room's echo. Never the footsteps, the creature or the way out. Two minutes without a gap, or another level, bring one step back.

Measured offline in Chromium on one server core, 40 s of each level, half of it a chase: the whole graph took 20 to 30% of real time before this and takes 4.5 to 8% with it (a silent creature was half of
the calm part of that). Every octave up to 4 kHz is within about 1 dB of what it was; the one at 8 kHz is 2 to 5 dB lower.
Two channels cost a quarter more than one (levels 0, 1, 2 and 6, measured the same way: 6.7, 9.5, 12.3 and 8.5% became 8.1, 11.6, 15.3 and 11.1%), nearly all of it the second half of the echoes, which are also the first thing `shed` leaves out.
The end of the game (from the bridge to the hiss, 37 s) takes 2.3 to 2.9 s of one core offline where it took 3.3 to 3.8, although much more is heard in it: there is no echo once the door is shut.

### Falling (`rush.js`)

Three loops, another noise in either ear, on tapes that run faster the faster they fall: `roar` (the air, in gusts, beating on each ear by itself; its top opens with the speed), `cloth` (sleeves and a jacket) and, in a shaft, `walls`
(seams going by, left and right in turn, each dropping in pitch as it passes, and a whistle over them). It begins at 5 m/s, in a shaft at 1, and is all there at 24 (`FALL`). Down the pit of level 0
and out of the dark over the pool of the baths that is one sound, across the change of level; measured, it comes up from under the room to 8 dB over it, and the water shuts it off within 30 ms (`stop`).
The loops are made a slice a frame (850 of them) while a level is played, and are off the graph while nobody falls.

### Footsteps (`footsteps.js`)

One buffer a step, written from the floor's row in `floors`. A phone's speaker has nothing below 300 to 400 Hz, so a floor has to be told by what is above that: how bright the knock is, how long it rings, and what
goes on after it (`AFTER`: pile getting up, vinyl letting go, a board creaking, foam breathing out). On the baths' tile there is a film of water: a slap, a small suck as the sole lifts, drops; more of all of it in a
puddle (`puddle`: always in the same places, more of them near a pool). Hard floors throw the step back and forth between the walls (`flutter`), at the height of the room: a buzz in a corridor, separate returns in a hall.
Runs, jumps and landings use the same rows. To compare floors, measure them behind a 450 Hz high-pass: level, centre of the spectrum, decay.

## Where to tune it

| To change | File | Look for |
| --- | --- | --- |
| Field of view, picture shape | `handheld.js` | `LENS` |
| Mouse sensitivity, turn timing | `aim.js` | `SENSITIVITY`, `duration` in `advance` |
| Ground force, braking, cutting | `legs.js` | `response`, `maxForce` in `drive` |
| How key combinations curve | `legs.js` | `share`, `grip`, `sharp` in `curve` |
| How a tape begins: when, how fast, which kinds | `opening.js` | `Opening` (`at`, `lift`, `look`), `HURRY`, `FREE`, `place` |
| Finding doors: reach, width, commitment | `doorway.js` | `REACH`, `ROOM`, `FACING`, `commit` |
| The lamp: when it comes on, the beam | `lamp.js`, `materials.js` | `LAMP`, `lamp()` |
| Step variety, stumbles | `legs.js` | `heavy`, `risk`, `force` in `plant` |
| Holding on: catching a fall, taking hold again, the point of no return over an edge | `climb.js` | `CATCH`, `ARREST`, `AGAIN`, `OVER`, `RESUME` |
| Landing from a drop | `player.js`, `handheld.js` | `HARD`, `FOLD`, `RECOVER`; the `land` event |
| Climbing: speed, reach, slips, steering | `climb.js` | `PACE`, `HURRY`, `HAND`, `FOOT` (`lead`, `time`, `per`), `reach`, `land`, `getOver`, `steer` |
| How the picture goes up a stair | `glide.js` | `LONG`, `taken` |
| Getting up onto things | `getup.js` | `STRIDE`, `KNEE`, `up` / `all` in `begin`, `deep` in `advance` |
| Drift, holding the shot | `handheld.js` | `loose`, `driftYaw`, `driftPitch`, `hold` |
| Weight shifts | `handheld.js` | `shiftT`, `weightGoal` |
| Stride swing | `handheld.js` | `pump`, `swingYaw`, `swingRoll` |
| Flinch | `handheld.js` | `flinch` |
| Autofocus speed and hunting | `tape.js` | `w`, `zeta`, `hunt`, the lock threshold in `METER` |
| Water on the glass | `lens-water.js`, `post.js` | `emerge`, `step`, `paint`, `wetLens` |
| Depth of field strength | `post.js` | `aperture` in `shutter` |
| Exposure and white balance | `tape.js` | `stops`, `balance`, `rate` in `METER` |
| Grain | `tape.js`, `post.js` | `PICKUP`, `uNoise` |
| Tape wear | `tape.js` | `RECORD` (each fault is commented) |
| Tracking slips, line jumps | `post.js` | `faults` |
| A chase's faults on the picture | `post.js` | `BREAK`, `strike`, `breaks` |
| Clock position, size, dates | `osd.js` | `Osd.update`, `night` |
| The deck's page of controls, arrows | `osd.js` | `CONTROLS`, `PAD`, `Osd.update` |
| Where a tape ends: when, its words, its picture | `ending.js`, `deck-picture.js` | `END`, `CARD`, `KEPT`, `words`, `picture`, `DECK` |
| Chase lens widening | `main.js` | `fovT` |
| Auto level (sound) | `recording.js` | `ALC` |
| How far to one side a sound can be | `recording.js` | `SIDE` |
| Tape sound: wow, flutter, band, hiss, dropouts | `recording.js` | `DECK`, `Tape.update` |
| A chase's sound cuts | `recording.js` | `DECK.cuts`, `DECK.cut`, `cutStep` |
| The operator's panting | `audio.js` | `pant`, `inhale`, `exhale`, `lungs` (its tone) |
| Falling: when it is heard, how much of what | `rush.js` | `FALL` |
| Mic EQ, preamp, camcorder motor | `audio.js` | `start` |

After touching any of it, run `npm test`. The footage test checks:

- turn times and overshoot at 20 to 144 fps;
- cadence, flight phase, planted feet that never slide, fixed bone lengths;
- stopping distance and walls;
- key combinations that bend the path without shoving the body or rolling the picture;
- quarter turns at a run, with and without fear;
- the lens staying within `WIDE / 2` standing still;
- how a tape begins, from the real starts of every level: the lens clear of everything, the feet
  free soon, the camcorder in their hands at the end;
- the tape chain wiring (no pass samples its own target, `cut` drops history), and a chase's
  faults (frequent, and none once it is over);
- the clock's nights and midnight;
- the auto level (a room near unity, a scream clamped and held, silence crept up, the same at
  20 to 144 fps), left and right,
  the transport's delay and speed limits, and a chase's sound cuts (often, never over 0.7 s,
  back at once when it ends, none without one, at 20 to 144 fps).

If the change touches the lens or the operator's sway, also run the encounter test
(`node --import ./test/lib/three-loader.mjs test/monster.test.mjs`), since the creature's
fairness depends on what the lens can see.

To look at the picture, run `node serve.mjs` and play. Headless Chromium can take screenshots
(see [tools.md](tools.md): `?debug=1`, software GL, never pointer lock), but only of still frames: the
wobble, hum bar, tracking slips and focus hunting only show in motion. Audio cannot be heard
headlessly. Levels can be read (an `AnalyserNode` with `--autoplay-policy=no-user-gesture-required`
and `audio.start()` from `page.evaluate`), which is how the auto level was tuned, but whether it
sounds right needs ears.
