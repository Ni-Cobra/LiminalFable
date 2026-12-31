# The thing

How the creature arrives, lurks, is spotted, moves, chases, camps over a diver, catches, and what
the world does around it. Its fairness rules are design principle 8 in
[AGENTS.md](../AGENTS.md); `test/monster.test.mjs` enforces them.

One creature at most, `src/monster.js`, tuned entirely by `TUNE` at the top of that file. There is never a second one on the picture, nor anything that
says there might have been.

It has no reflection: neither floor nor water shows it (layer 1, `reflection.js`).

- **Places** (`posts`, while `state` is `none`): from 18–32 s into a level (12 s more on level 0), and again 55–105 s after each chase, there are up to six places
  round you where it might be, 20–50 m off, at least 9 m apart, most of them the way you have been going and looking (`track` / `heading`, the last 5 s).
  A place is a few numbers: nothing is drawn, no leg is simulated. `seek` makes one try at one a frame until there are six, then eight a second, for better ones:
  from where you are a little way on (`walk`: up to 14 m, and perhaps 9 m more round a corner; `bearing`: rather through the opening you are making for, the way on that leads
  furthest of those near the way you go and look), from there the way somebody would look, as far as there is air (if there is too little of it two times running there are walls on both sides: then along them, which is how it finds the far end of a corridor in the metro), and
  there it stands: somewhere that *you could see from where you may be in a moment*, but do not see now. All in straight lines, so it costs some hundred cell
  lookups. Three times out of four it is then pushed into the corner of wherever that is (`tuck`: along the wall it would be seen against, and up to it, 1.4 m off both). Then a route from it to you is looked for, a little a frame, and it must not be a long way round.
- **Not where you have just looked** (`remember`, `shown`, `TUNE.recall`): every step and small turn of the camera is a view, kept for 12 s, and no place is one that a
  body, or the lower half of one, would have shown in in any of them. It is asked when a place is found, and once more before it is there. So a room you have looked over is empty until you have
  been somewhere else for a while, and what comes next is in what you have not seen: round the corner, beside the opening, at the end of the next hall.
- **Light** (`light`, `TUNE.bright`): it is black, so what shows it is the light behind it. A place is as good as the baked light (`lit`) at it and, more so, on
  what is behind it from where it would be seen. Dark places are refused at first, and taken when nobody has met it for `hunger` (25 s). While it waits it carries no
  darkness of its own: that comes when it is seen.
- **The one you see** (`wait` → `arrive` → `state: stalk`): a place is let go of when you come within 20 m, when it is over 62 m off, after 40 s, or when it is in the
  picture with nothing there (then it never was). Half a second to a second before one could come into view (`soon`: a clear line from where you
  will be by then, or its place nearly in the picture as you turn), it is there: the body, and its legs one a frame, each where it cannot be seen from here. If any of it would show, it is
  not there after all. If you then go another way for 1.2 s it is only a place again. So one body at most, a few times a minute.
  "Out of sight" is judged from anywhere within `WIDE` (6 cm) of the lens, since the operator sways even standing still; and a line of sight is checked through every
  cell it crosses (`clear`), never in steps, which would see through the corner of a wall. It stands as it was put, perfectly still and silent.
- **Not while something else is happening**: there are no places while one of the building's own happenings is going on or for 9 s after
  (`noSpawn`, from `Happenings.hold`; [levels.md](levels.md)), and none of those begins while it is there. A happening that is only due keeps nothing away, and places
  that nobody has seen do not keep a happening waiting. Nor are there any while you swim, climb, ride a belt or a slide or lie under balls, nor within 30 m of a way out.
- **Where walls stop at the chest** (`pen`: from five ways out of twelve there is, within 5 m, something in the way that
  you could look over; level 0's `halfwalls`, and corners like it anywhere) it lies down: its body half a metre off the floor, below the tops of the walls,
  and most of its legs up over them to the ceiling (`TUNE.crouch`). It lies still like that until it is seen, and then it stands up.
- **Rooms nested in rooms** (`inside`): coming to such a place, it is six times out of ten in the innermost of them (if that can be seen from 20 m off), where the
  ceiling is lowest and it hardly fits; its legs come out through the doors. With the doors in line you look through all of them at it.
- **Spotted** (`state: spot`, `stare`): if any of it (body or any bone of any leg) is on your screen for 0.2 s, it has been seen, and there are no other places any more.
  Lights come on in the front of it, one after the other, with a few small wet clicks; everything in the building that hums stops; the light begins to die round it; and it goes to
  **the middle of your picture**: sideways, facing you, up to 15 m/s and stopping dead, at most 26 m of the way, its feet audible. The middle is the middle half of its width and of its height (`TUNE.middle`, `offMiddle`):
  if it is there already it stays where it is, and if not it comes no further across than that. `aim` tries places from the edge of that part inward and then outward (`MARKS`), the first it can fly straight to with all of its
  body in view, or the way round (nav.js) to a much better one; if there is nothing but a wall in the middle, as near to it as there is room. If only a leg was seen, it comes out from behind whatever that was
  (`findFrame`, if there is no better way). It follows if you turn a little, and does not run round you if you turn your back.
  It never comes nearer in doing so than it was, or than 23 m (`keep`), with that much more room for somebody who is walking towards it.
- **Then it comes**: 0.25 s after its body is in that middle part of the picture, 2 s at most if it is not (`TUNE.stare`), looking away or not. Nothing touches the camera: it is the creature that moves.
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
  1.5 s (`drop`; in the gym, where hall lies under hall, somebody who goes on over one edge after another can shake it off like that, even walking). All that is what keeps runners able to escape, in the open and in narrow places. **Someone on a climbing wall**, or getting up onto something with their hands (getup.js), goes up slower than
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
  would give up if you are 42 m away (or 8 m further than where the chase began), out of sight
  for 10 s and 24 m off, or after 26 s and 15 m off — but it only goes while nothing of it is on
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
- **Nets are not solid to the eye** (the playground's frames): it cannot get through one, but you see it behind one and it sees you (`through`, genlib.js).
- **Belts** (the airport): one that carries you towards it slows it by as much (`ride.vx`), so running the wrong way along a walkway costs you nothing; one that carries you away is yours alone.
  It cannot see through the rubber strips a belt goes in by, nor follow through the hole, nor take hold of you in there: it makes for where you went in, and learns where you are when you stand up. It does not turn up while you lie on one, and if you come within
  20 m of it unseen it has gone, as anywhere: so what is on the other side of the strips is never it.
- **It does not come aboard**: none turns up within 30 m of the gate, and when the door of the aircraft shuts a chase is over.
- **Frames**: routes there count going up and down as well as across (`tiers` in nav.js), or it would lose everybody by coming over the top.
- **Slides**: it cannot take hold of somebody on one, and does not follow down it: it makes for the last place you stood, and learns where you are when you land.
- **Caught** (within 1.5 m across, no more than 1.8 m above or below your chest, nothing between,
  and your head out of the water): the camera is wrenched to face it for 0.15 s (`CAUGHT` in main.js), its lights as wide as they go and filling the picture, with a last
  scream of its own (`voice.kill`: a shriek choked into a gargle, close and almost dry, both
  reverbs pulled out from under it), the audio cuts to hiss and the deck shows the end-of-footage card, which offers "next footage" (a new world,
  from `?level`; [camcorder.md](camcorder.md), Where a tape ends).
- **Darkness**: light dies in a ball 8 m across around its body and under each foot (`uDark`,
  `uFeet` in the world shader; from the moment it is seen, and more once it comes; it fades in over a couple of seconds so it never pops into view),
  and a camera-facing haze darkens the air around it.
- **The lights during a chase** (`failing.js`, numbers in `FAIL`): certain lamps, three in ten, always the same ones (by a hash of where they hang), would fail; the nearest four of those do. Each
  flutters, gives up for one to three seconds, strikes again and holds for a while, taking with it the light round it (`uFail`: [world-model.md](world-model.md)), and is heard where it hangs. All other lamps stay on. When it is over each comes back
  and stays. **Where the building has one set of breakers** (`breakers` in `LEVELS`: the airport) no lamp flickers: all of it goes dark at once, the drawn roof too, for 2 to 4 s, with a deep thump and the hum gone, and comes back in one go. That is
  never in the first 5 s, and it has always been light for twice as long as it will be dark, so never more than a third of a chase, whenever it ends.
- **The camcorder's lamp never fails in one**: it is on in the frame it gets dark, stays on until the chase is over, and is 6.5 times as strong, thrown wider and reaches further (`LAMP.hunted`, `run`; [camcorder.md](camcorder.md)).
- **The picture during a chase**: the lens widens and fringes and the picture goes darker from the edges in, in uneven waves (`uFear` in post), never so far that the lamp is no use. The camcorder, run with and knocked about, keeps losing lock: a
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
- **Model**. Pure black (`darkMaterial`): no light, shade, fog or detail on any of it but
  its lights; only its outline moves (the body writhes, the front plate keeps still), and past where
  the world is drawn it fades into the far colour like everything else. The leg sheaths and hanging
  strands close at both ends, including the fine tips that lift off the floor.
- **What it has for a face** (`LIGHTS`, `face()`: one mesh of fourteen flat discs, all of it worked out in the shader): no eyes. Plain white circles, bright from edge to edge, the largest twenty centimetres
  across and the smallest a few centimetres, each wandering slowly over the front plate and the mass under it on a way of its own, over one another and apart; some swell while others go out and come again somewhere else. Never two that belong together: nothing in it may
  be arranged, nor have a pupil or a lid. Dark until it knows it has been seen. They are drawn over the darkness round it, with a glare of their own, so that in the dark they are what there is of it; and the first
  few never get smaller than a line or two of the tape (`uDot`), so that from 45 m they are a handful of points that move, on a telephone's screen too.
- **Legs**: twelve, of three kinds (6.2–7, 5–6 and 4–4.8 m), thick, and most of them reach as far
  as they can, so there is nearly always a foot on the floor or the ceiling a long way off (in a
  hall too tall for the up-reaching ones, they come down). Each foot stays planted until the body,
  projected ahead along its route, has left it behind; then it ray-casts from that point ahead
  for floor, wall or ceiling and steps there (the hip must reach it in a clear line), never with
  both neighbours in the air. Knees bend toward open air (a few candidate planes are tested
  against the cells).
- **The runner in the test** runs as somebody would who keeps their head: every second it works out how soon the creature could be anywhere, and
  takes a way, eight seconds long, on which it is everywhere first (`escape`); it goes up a wall only with the time for it, and slows for tight corners. It sees a slide that hangs in its way (`slides` in nav.js), and knows its
  way about as no player does, so what it measures is whether there *is* a way out, not how hard it is to find.
- How often it is met is measured, not checked: `BAKED=1 ... monster.test.mjs 32 0,1 meet` (tools.md). Somebody who explores without a rest meets it first after about 50 s (40 in the airport)
  and three times in six minutes; when nothing waited but one, 20 s later and twice. Longer pauses (`first`, `again`) make it rarer.
- **Where runners are caught it is nearly always a dead end**, not a race lost: a room with one door, the end of a platform. The cure is another way out (`airport-loops.js`, `round` in metro-station.js),
  not a slower creature. In the airport nine in ten get away, begun in the terminal or down in the metro (`L6 metro` in the test: half of them in its corridors, half on its platforms).
- Change `TUNE`, then run the encounter test: it fails if a frozen or walking player escapes, if
  runners mostly do not, if it takes longer than `stare` to come, comes nearer or moves unseen, is first seen from under 20 m, is drawn while it is nowhere, or is mostly not in the middle of the picture when it comes, if it is in reach and does not catch, if it
  ever has someone whose head is under water, if it does not camp over a diver or gives up over
  one, if someone who comes up under it is not caught, or if
  any fairness rule breaks. It also reports how often a creature seen only by a leg got its body
  on screen before it came.

