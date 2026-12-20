# The thing

How the creature arrives, lurks, is spotted, moves, chases, camps over a diver, catches, and what
the world does around it; plus drowning. Its fairness rules are design principle 8 in
[AGENTS.md](../AGENTS.md); `test/monster.test.mjs` enforces them.

One creature per level at most, `src/monster.js`, tuned entirely by `TUNE` at the top of that file.

- **Arrival** (`state: pending → stalk`): 30–40 s into a level (25 s more on level 0), then again
  75–135 s after each chase, and 1–6 s after it left unseen, so a room ahead may hold it at any
  time. It lies in wait 16–50 m ahead, within 45° either side of *your way*: the average, over
  the last 5 s, of where you walked and where you looked (`track` / `heading`, sampled every
  0.25 s). Never more than 100° off where you look as it arrives (never behind you), and always
  somewhere you cannot see from where you stand (a room by your way, round a corner). It checks
  it can fly to you, and puts its legs down out of your sight; if any part of it would be on
  screen it tries elsewhere.
- **Lurking**: it does not come to you. It waits where it arrived, perfectly still, and rattles
  and croaks now and then. Nothing it does brings it into view: any settling of the body and every
  leg swing is posed in advance and refused if any bone would show (`hiddenAt`, `swingHidden`).
  "Out of sight" there (and when it arrives) is judged from anywhere within `WIDE` (6 cm) of the
  lens, since the operator sways even standing still; and a line of sight is checked through every
  cell it crosses (`clear`), never in steps, which would see through the corner of a wall.
  If any of it (body or any bone of any leg) is on your screen for 0.22 s, it has been seen. If you
  get within 9 m without seeing it, if it has been more than ~110° off your way for 2.5 s (you
  went another way), or after 15–35 s (longer if it is far off), it leaves with a skitter and
  soon waits somewhere else ahead.
- **Spotted** (`state: spot`): once seen, its eyes open and the chase starts 0.6 s later, or 0.2 s
  if its body (its head) was in view at that moment; looking away does not stop the clock. Seen
  only by a leg, it uses those 0.6 s to scuttle (up to 12 m/s, at most 6.5 m of the way, never
  within 7 m of you) to the nearest place where its body is well inside your view: a
  breadth-first search through the air around it, any way including up and down, round a door
  jamb if it must (`reframe` / `findFrame`).
- **Moving**: the body floats halfway between floor (or the surface of any water) and ceiling
  (`hover`; under a ceiling higher than 5.8 m it keeps to 2.9 m up) and flies:
  routes are A* over bands of air (nav.js, fly mode), so it crosses pits, water, railings and the
  voids between storeys, but never walls, windows or slabs. Climbing costs it speed, and hauling
  itself over an edge you would have had to walk round slows it to 55% for half a second; water
  under it slows it exactly as it slows you (`wade`: down to `SWIM_SPEED` over deep water, while
  you swim), and in a low, narrow place (a ceiling under 3.2 m and a wall within 0.8 m: a
  doorway, a corridor of flats) it has to fold itself through and goes at 75% (`cramped`). That is
  what keeps runners able to escape, in the open and in the estate's warrens. It never goes into water: over it its
  body keeps at least 0.8 m above the surface (`dry`) and its feet stand on the surface (foot rays
  treat water as solid; a foot coming down on it is a plop). Over a swimmer it comes in low, no
  more than 2.3 m above your feet.
- **Chase**: it screams, then lunges at 9 m/s, but only while you keep looking at it and never
  inside 7 m (longer when first seen from far off). Seen from further than 25 m, it then comes at
  8 m/s until it is within 25 m (at most 12 s; it does not give up meanwhile). After that it
  flies at 5.7 m/s and tires after 16 s. You run at 6.0 while chased
  (`playerBoost` 1.2). It follows its routes, or comes straight at you when it can (halfway up
  the air you stand in, or at your face in a tall hall), rising or sinking as it comes. It
  would give up if you are 38 m away (or 5 m further than where the chase began), out of sight
  for 10 s and 20 m off, or after 26 s and 15 m off — but it only goes while nothing of it is on
  screen, and then it is simply not there (no sound; the darkness it carried lifts slowly).
- **Camping**: if your eyes go under water while it chases you (or you are under when the chase
  starts), it cannot reach you (a head whose eyes are more than `safe` 0.2 m under is out of reach,
  so the catch never passes through the surface). It comes over the water above you and hovers
  there, low (`campY` 0.9 m over the surface; if a wall keeps it from coming down right over you,
  it comes down beside you, never staying up in the middle of a tall hall), following you wherever you swim under it at its full
  chase speed (no tiring, no slowing over water: swimming the length of a canal under water does not
  shake it). Its screams stop; instead it waits in a quieter register (voice.js `wait`), its feet
  tapping restlessly on the water. While it camps the chase's give-up rules are suspended (it does
  not tire, lose sight, get stuck or leave), and the chase goes on: no pausing, the tape breaking up
  and its sound cutting out, the failing lights (but no panting: you are holding your breath). It
  ends one of three ways: your head comes up within its reach (caught, as usual); you stay down
  until you drown (`BREATH`); or you come up out of its reach (rare: it keeps up), and `campHold`
  0.6 s later the ordinary chase resumes where it left off.
- **Caught** (within 1.5 m across, no more than 1.8 m above or below your chest, nothing between,
  and your head out of the water): the camera is wrenched to face it for 0.3 s with a last
  scream of its own (`voice.kill`: a shriek choked into a gargle, close and almost dry, both
  reverbs pulled out from under it), the audio cuts to hiss and the end-of-footage card offers "next footage" (a new world,
  from `?level`).
- **Darkness**: light dies in a ball 8 m across around its body and under each foot (`uDark`,
  `uFeet` in the world shader; it fades in over a couple of seconds so it never pops into view),
  and a camera-facing haze darkens the air around it.
- **During a chase**: lighting fails in patches level-wide (`uPanic` in the world shader), the lens
  widens and fringes and the picture goes dark from the edges in, in uneven waves, and now and then
  almost to black (`uFear` in post). The camcorder, run with and knocked about, keeps losing lock: a
  new fault on the tape every second or so (a torn band, the picture flagging sideways, lost to
  snow, its colour gone; `breaks` in post.js), and its sound cuts out for up to 0.7 s every couple
  of seconds and whenever the picture is snow (`cutStep` in recording.js); no fault starts once the
  chase is over, and the sound is back the moment it ends, so the last scream at a catch is never
  cut. The operator pants right at the mic (`audio.pant`): fast and ragged, faster the closer it is
  and the harder you run, trembling and catching when it is close, settling slowly for a long while
  after; it is muffled, and the camcorder's auto level dips on the loudest breaths. Not while you
  swim or are under: the swimmer's breaths and the held breath take over. Letting go of the mouse
  shows "not now", which is torn away 1 s later — no fade, the sound slams back, a scream, a hard
  camera jolt; further pauses do nothing until the chase is over (then a refused pause happens).
- **Legs**: twelve, of three kinds (6.2–7, 5–6 and 4–4.8 m), thick, and most of them reach as far
  as they can, so there is nearly always a foot on the floor or the ceiling a long way off (in a
  hall too tall for the up-reaching ones, they come down). Each foot stays planted until the body,
  projected ahead along its route, has left it behind; then it ray-casts from that point ahead
  for floor, wall or ceiling and steps there (the hip must reach it in a clear line), never with
  both neighbours in the air. Knees bend toward open air (a few candidate planes are tested
  against the cells).
- **Drowning** is not the creature's doing: 20 s with your eyes under water (`BREATH`, player.js;
  coming up resets it) and the footage ends the same way, without the scream: a last breath that
  is water (`audio.drown`), then the audio cut and the end-of-footage card. From 10 s the picture
  goes dark in pulses from the edges in (`uBreath`), each a thud in your ears (`audio.strain`),
  faster and darker until it is black at 20 s.
- Change `TUNE`, then run the encounter test: it fails if a frozen or walking player escapes, if
  runners mostly do not, if the spotted delay is off, if it is in reach and does not catch, if it
  ever has someone whose head is under water, if it does not camp over a diver or gives up over
  one, if a diver who stays down does not drown or one who comes up under it is not caught, or if
  any fairness rule breaks. It also reports how often a creature seen only by a leg got its body
  on screen before it came.

