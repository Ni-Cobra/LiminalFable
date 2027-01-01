# The current brief

What the owner of the game has asked the loop for, so that it survives a summarised conversation or a
new container. The orchestrator reads it before every round, and keeps "Where it stands" true.

## Loop 2 (from 31 December 2026, branch `loop-2`), in the owner's words

> Overall, it's cool but there's so much polishing needed
> As we add more content, more and more often I stumble onto things that look like "slop" / low effort
> The airport level is kinda unsalvageable, again the overall direction is fine, it's better than before, it's more about the execution and details, at no point I feel like "I'm really in an airport". But this might be a session on its own so put this aside.
> We will instead focus on the other levels.
>
> Most of all : the props
> Many of them are very unpolished or look like drafts
> Keep the methodology of the continuous-improvements skill.
> What the agents will do : audit the models, see if they match the quality standards of something that genuinely look realistic (might be both vision but also some stats about triangles, textures or other stuff etc), and improve them
> To compensate the higher-resolution models make them slightly more rare in worldgen, they will be more rare but better.
>
> Props isn't the only work, focus on everything, most particularly worldgen
> Levels that need the most improvements are sports (climbing gym still feels a bit off, maybe make stadium roof less boxy, other stuff etc), playground could see some improvements too
>
> I also caught issues like Z-fighting
>
> Write all of what I said somewhere if you need to check later
>
> Make a branch loop-2 from most recent work
>
> Also, the weekly usage has resetted, and this time don't go above 60%
>
> I'll be away for a while, manage the tasks autonomously
>
> Yeah honestly for the props use any kind of tool you need maybe sculta isn't the best idk just do whatever you feel is the best for you to make it look good
>
> Thinking about it, you can go up to 70% actually. At 70%, finish the current loop and don't start another
>
> Btw, know that if you press V in debug mode it removes the VHS filter, maybe easier for you to see things ?
>
> I haven't played myself but from the screenshot I can see in the conversation you seem to have been doing a good job
>
> If you don't know what else to do, you can start tackling the airport
> I don't really have time to explain everything but this severely need some SERIOUS improvements, not just props but especially structural, worldgen, shape of the rooms, structures (like columns) that don't consider that the ceiling is supposed to be open, everything... Be very critical about it and have full creative liberties, I want to be impressed when I get back

## What follows from it

- **The airport (level 6)** was first set aside, and is now wanted: a serious redesign with full creative liberty (structure, shapes of rooms, columns that take account
  of the open roof, then props). It comes before z-fighting and the worldgen of the offices, baths and mall. "I want to be impressed when I get back."
- **Better, not more.** No new props or room variants until those that exist are good. What cannot be made good is taken out.
- Order of importance: props; worldgen; the sports centre (climbing gym, stadium roof); the playground; z-fighting everywhere; then the rest.
- Better models are set out slightly less often, so that the cost in triangles stays about the same.
- **At 70% of the weekly limit**, finish the round in flight and start no other (first said 60%, then raised; this replaces the 85% of the skill).
- The owner is away: decide, do not ask.
- Judge pictures in the clean view (V in debug mode) as well as through the tape: flaws show much better there.

## Still true from before

- Two developers at a time, Sonnet for most work, Opus for engineering and big things, effort by need; simple items in bulk; little time on tests.
- No room is an activity or a minigame; the operator is never shown; nothing can be read; no new levels.
- The owner plays on a Nothing Phone 3a (Chrome, touch) and on a PC.
- Known leftovers: a jump beside a sloped belt or on bending ground can jolt the player; the baths are the hardest level to get away in (84%);
  some climbing gym views draw 1.3 M triangles.

## Where it stands

- Done: the climbing gym rebuilt as a building (halls, designed walls, routes) and the stadiums with roofs that span (0d00b7f).
  Left there: panels too streaky, holds too dark and small to read as routes, a few drops of 25 to 30 m, rods and ropes only drawn.
- Done: the foundation of the props (1f93bba): a modelling kit, about 40 materials, levels of detail, `tools/audit.mjs`, the standard (docs/models.md),
  a verdict on every prop (docs/props.md), and the first dozen, whose quality is the bar. Look at a developer's sheet of pictures before taking props in.
- Done: the playground's rooms (soft-play frames built by the piece, sheds with girders, kerbs, clean vinyl). Left there: white balls under the garden's sun
  still glare, tree crowns are blocky from near by, party corridors have too many doors, frame halls have much empty floor.
- Z-fighting: `node test/lib/coplanar.mjs <level> [seeds] [blocks] parts`. Architecture is clean; what flickers is parts of old box props (mall food halls and shops
  worst, party rooms), so rebuilding the props cures most of it; run it again when they are done.
- Done: the mall's props (b7c461c; still old there: servery, galley, menu, marquee, poster, fakeplant, planter, vending, photobooth, freezer, foldtables, lamps,
  rollcage, bed, gumball, scrubber, ropes) and the offices' (77827af, all of them).
- Done: props are drawn in 3 calls whatever their number, in the climbing gym too (e4306de); the sports centre's props with the gym's panels and holds. Still old
  there: the bowling alley's `chairs` and `shoes`, `scoreboard`, `gymaid`'s corners. Stadium roofs and trim have about 3.4 m2 of overlapping faces.
- In progress: the baths' props and the rest of the mall's (Sonnet); the playground's, with what is left of its rooms (Sonnet).
- Next: z-fighting with `parts` on all levels (stadium roofs first); worldgen of the offices, baths and mall: layouts, proportions, joints, placing.
- Props half sunk in walls or floors read as mistakes now that they look real: `fit.meant` stops it on levels 0 and 3; do the same on the others.
- **Paused** by the owner on 1 January 2027 (they need their usage for something else), at about 54% of the week. To take up again, when they say so: turn the hourly check
  back on; resume the two Sonnet developers (baths' props and the mall's rest: worktree-agent-a4e7646331f250a7f; the playground's props: worktree-agent-adc64df56a1e30d7b;
  both unreviewed since they were cut off); and give the airport (airport.md, Opus, high) the first free place.
