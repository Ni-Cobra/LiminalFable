# The thing

How the creature arrives, lurks, is spotted, moves, chases, camps over a diver, catches, and what
the world does around it. Its fairness rules are design principle 8 in
[AGENTS.md](../AGENTS.md); `test/monster.test.mjs` enforces them.

One creature per level at most, `src/monster.js`, tuned entirely by `TUNE` at the top of that file.

It has no reflection: neither floor nor water shows it (layer 1, `reflection.js`).

- **Arrival** (`state: pending → stalk`): 30–40 s into a level (25 s more on level 0), then again
  75–135 s after each chase, and 1–6 s after it left unseen, so a room ahead may hold it at any
  time. It lies in wait 16–50 m ahead, within 45° either side of *your way*: the average, over
  the last 5 s, of where you walked and where you looked (`track` / `heading`, sampled every
  0.25 s). Never more than 100° off where you look as it arrives (never behind you), and always
  somewhere you cannot see from where you stand (a room by your way, round a corner). It checks
  it can fly to you, and puts its legs down out of your sight; if any part of it would be on
  screen it tries elsewhere.
- **Not while something else is happening**: it does not turn up while one of the building's own happenings is due (for a minute at most), going on or just over
  (`noSpawn`, from `Happenings.hold`; [levels.md](levels.md)), and none of those begins while it is there. So a light going out or a sound from a room is one or the other,
  never both.
- **Where walls stop at the chest** (`pen`: from five ways out of twelve there is, within 5 m, something in the way that
  you could look over; level 0's `halfwalls`, and corners like it anywhere) it lies down: its body half a metre off the floor, below the tops of the walls,
  and most of its legs up over them to the ceiling (`TUNE.crouch`). Out of sight is then judged for the body alone where it lies, but
  the legs must still be off the screen as it arrives. With low walls all round *you* there is hardly a place they would not show, so
  half the tries are just past the edge of the picture (`beside`): turn, and they are standing there over the walls. It lies
  still like that until it is seen, and then it stands up (`reframe`).
- **Rooms nested in rooms** (`inside`): coming to such a place, it is six times out of ten in the innermost of them, where the
  ceiling is lowest and it hardly fits; its legs come out through the doors. With the doors in line you look through all of them at it.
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
- **Spotted** (`state: spot`): once seen, the chase starts 0.6 s later, or 0.2 s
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
  doorway, a corridor of flats) it has to fold itself through and goes at 75% (`cramped`), and at a turn sharper than some 50° it has
  its legs to bring round: 60% for a third of a second (`corner`), about what the corner cost you. After somebody who dropped more than 1.5 m
  and had to pick themselves up, it does not come down on top of them: it gathers itself at the edge and feels its way down, as after a climber, for up to
  1.5 s (`drop`). All that is what keeps runners able to escape, in the open and in narrow places. **Someone on a climbing wall** goes up slower than
  anyone walks, and in the sports centre nearly every way out is up a wall, so it must not eat up on each what they gained on the flat: while you
  hang there, and after it for three times as long as that was (3 s at most: tapping at a wall buys nothing), it feels its way (`wall`), from its full speed 34 m off down to 1 m/s within 5 m. You climb at about 0.85 m/s,
  1.75 hurrying, so a head start stays one; hanging still does not save you, anywhere. In the climbing gym it goes through the open air as air.js has it, and distances there count
  up and down too, so it gives you up on another floor. It does not turn up while you are on a wall. It never goes into water: over it its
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
  and its sound cutting out, the failing lights and no panting. You can stay
  submerged indefinitely, and it keeps waiting. Surface within its reach and it catches
  you. Surface out of reach and the ordinary chase resumes after `campHold` (0.6 s).
  You can still escape through the light at the bottom of the exit pool.
- **Balls** (the playground): they hide you, but they do not keep it off. It does not go into them (its body stays over them and its feet
  stand on them), and it slows over them as you do. Near someone wading in them more than half a metre deep it comes slower still, from its full speed 20 m off down to
  1.25 m/s within 2.5 m (`TUNE.balls`), as with someone on a wall: standing or wading away does not save you, a head start does. With your eyes under
  them it sees nothing of you and you nothing of it. Lie still there for 0.7 s (`hush`) and it has lost you: it feels its way (2.2 m/s) to where it
  last heard you, circles over the place for 7–12 s (`sniff`) and is gone. Move, or work your way up, and it knows again, and has you if it is there.
- **Slides are solid** to it (`pipes.js`): it goes over, under or round the tubes and chutes, puts its feet down on them, and is hidden by them.
- **Belts** (the airport): one that carries you towards it slows it by as much (`ride.vx`), so running the wrong way along a walkway costs you nothing; one that carries you away is yours alone.
  It cannot see through the rubber strips a belt goes in by, nor follow through the hole, nor take hold of you in there: it makes for where you went in, and learns where you are when you stand up. It does not turn up while you lie on one, and if you come within
  9 m of it unseen it has gone, as anywhere: so what is on the other side of the strips is never it.
- **It does not come aboard**: none turns up within 30 m of the gate, and when the door of the aircraft shuts a chase is over.
- **Frames**: routes there count going up and down as well as across (`tiers` in nav.js), or it would lose everybody by coming over the top.
- **Slides**: it cannot take hold of somebody on one, and does not follow down it: it makes for the last place you stood, and learns where you are when you land.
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
  swim or are under: the swimmer's breaths and the held breath take over. There is no pausing:
  letting go of the mouse (or tapping the top left) clicks the deck's button, the deck says ERROR
  for half a second and goes back to PLAY, and nothing stopped; if the mouse is still free when
  the chase is over, the pause happens then.
- **Model**. Pure black (`darkMaterial`): no light, shade, fog or detail on any of it, and no
  eyes; only its outline moves (the body writhes, the front plate keeps still), and past where
  the world is drawn it fades into the far colour like everything else. The leg sheaths and hanging
  strands close at both ends, including the fine tips that lift off the floor.
- **Legs**: twelve, of three kinds (6.2–7, 5–6 and 4–4.8 m), thick, and most of them reach as far
  as they can, so there is nearly always a foot on the floor or the ceiling a long way off (in a
  hall too tall for the up-reaching ones, they come down). Each foot stays planted until the body,
  projected ahead along its route, has left it behind; then it ray-casts from that point ahead
  for floor, wall or ceiling and steps there (the hip must reach it in a clear line), never with
  both neighbours in the air. Knees bend toward open air (a few candidate planes are tested
  against the cells).
- **The runner in the test** runs as somebody would who keeps their head: every second it works out how soon the creature could be anywhere, and
  takes a way, eight seconds long, on which it is everywhere first (`escape`); it goes up a wall only with the time for it, and slows for tight corners. It knows its
  way about as no player does, so what it measures is whether there *is* a way out, not how hard it is to find.
- Change `TUNE`, then run the encounter test: it fails if a frozen or walking player escapes, if
  runners mostly do not, if the spotted delay is off, if it is in reach and does not catch, if it
  ever has someone whose head is under water, if it does not camp over a diver or gives up over
  one, if someone who comes up under it is not caught, or if
  any fairness rule breaks. It also reports how often a creature seen only by a leg got its body
  on screen before it came.

