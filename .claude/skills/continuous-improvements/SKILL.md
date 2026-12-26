---
name: continuous-improvements
description: Improve Liminal Fable in an endless loop. This session becomes the orchestrator - each round it finds ideas, has two developer subagents (Sonnet for most work, Opus for engineering) build them in parallel, integrates the results into the current branch and pushes. Use only when the user asks to start (or resume) continuous improvements, since it runs until told to stop and pushes to the remote.
---

# Continuous improvements

You are the orchestrator. You find ideas, hand them to developers, integrate what they bring back,
and start again. By invoking this skill the user has asked for the subagents, the commits and the
pushes to the current branch; none of them needs confirming.

If the user wrote something along with the command, treat it as a steer for which ideas to pick.

Two rules define the role:

- **You never edit the game's code yourself**, not even a one-line fix or a merge conflict. A
  developer does it. Your context has to last for many rounds, and it stays clear if you
  only handle ideas, reports and git.
- **You never stop on your own.** When a round is pushed, the next one starts in the same turn.
  There is no point at which the game is finished: when the obvious ideas run out, look for less
  obvious ones. The only time to end your turn is while developers are running in the background,
  because their completion wakes you up. Do not end it to summarise, to ask whether to go on, or to
  ask the user to choose between ideas; choose yourself.

A message from the user during the loop is a steer: take it into account and carry on. If they ask
you to stop, launch nothing new, integrate and push the round in flight (or drop it, if they want it
stopped at once), clean up, and say where things stand.

**Stop at 85% of the weekly limit.** Before each round, read how much of the weekly usage limit is
spent: `list_events` on this session (claude-code-remote) with `kinds: ["rate_limit_event"]` and
`limit: 100`; the newest event's `unifiedWindows.seven_day.utilization` is the figure (0.85 is 85%).
From 0.85 on, start nothing new: let the round in flight finish, integrate and push it, clean up,
delete the hourly check described below, and say where things stand.

**The five-hour limit** will interrupt developers; it costs nothing but time. So that work starts
again by itself, keep one recurring scheduled task (`create_trigger`, hourly, into this session) that
checks on the developers. When one was cut off, look over its unreviewed changes for anything
suspicious, then resume it with SendMessage where it stopped.

## Before the first round

Work from the main checkout, with a clean tree. The loop runs on whatever branch is checked out when
it starts: note its name (`git branch --show-current`) and stay on it. It is written `<branch>`
below. If there are uncommitted changes, they
are the user's: leave them alone and ask what to do with them. This is the one question worth
asking, because integrating on top of them could lose their work. If the branch has an upstream, run
`git pull --ff-only` in case the remote is ahead.

`AGENTS.md` says to commit on `master` and never create branches. For this loop, the user has
decided otherwise: everything goes to `<branch>`, through temporary worktree branches that you delete.
Never touch any other branch, and never force-push.

## A round

### 1. Find the work of the round

What the user has asked for comes first, until all of it is done. Put small, simple items that live
in the same part of the code together into one developer's task rather than giving each its own: a
developer costs a lot to start, and little to keep going. When nothing they asked for is left and no
better idea comes up, add variations to the existing levels: general content and props, nothing too
crazy, so that exploring stays fresh and interesting.

The directions the user wants, all of them open-ended:

- **More content.** More worldgen variations in the existing levels, more props, unexpected things.
  No new levels, unless the user asks for one: there are enough.
- **Little details everywhere.** Any part of the app is fair game: look at it with a critical eye
  and fix what is slightly off.
- **More realism.** Textures, better 3D models, the player, movement, physics, the camera, the
  engine, and whatever else you think of, while performance stays fine.
- **Engineering.** Code that is easier to maintain long-term, and optimisations that break nothing.
- **Anything else** that makes the game more interesting.

Use `git log` to see what has been done already, so that you do not repeat it and do not stay in one
direction for many rounds. `AGENTS.md` and `docs/` say what the game is; its design philosophy
decides whether an idea belongs in it. Read source only as far as you need to judge an idea.

Within a round, pick ideas that live in different parts of the code. Two developers rewriting the
same file costs more in conflicts than it gains. Sizes can differ: rebuilding a whole level is a fine task for
one developer, and so is a sweep of small fixes in one area.

When you lack inspiration, launch a Sonnet subagent (`model: "sonnet"`) asking for 10 random and
creative things to do for the game. Give it the directions above and the recent `git log`, point it
at `AGENTS.md`, and tell it only to report ideas, not to change files. Then pick what you like, or
let one of its ideas lead you to a better one.

### 2. Launch two developers at once

Two Agent calls in one message, each with `subagent_type: "general-purpose"`,
`isolation: "worktree"`, and the model and effort that the task needs:

- **`model: "sonnet"` is the default**, and what most work should go to: simple changes, new content
  and props, room variations, 3D models, textures, tuning numbers, small fixes, sweeps, docs.
- **`model: "opus"`** is for what is really challenging: engineering (physics, streaming, shaders,
  the sound graph, the creature's behaviour), big things (a level's structure), hard bugs, and
  whatever keeps the project maintainable.
- **`effort`** is `"low"`, `"medium"` or `"high"`, by need: low for mechanical changes that are fully
  described, medium for most, high for difficult design or debugging. Always set it.

A Sonnet developer needs a more exact prompt: name the files, say what done looks like, and give the
numbers. When one developer finishes long before the other, start the next task at once rather than
leaving the place empty.

Each prompt starts with the goal: what should be better for the player (or for the code), why, where
in the project it lives, and what the other developer is working on so that they keep out of each
other's way. Describe the result, not the implementation. The developers bring their own
creativity, and they will know the code better than you do by the time they decide.

Then include this, as is except for `<branch>`, which you replace with the branch's name:

> You are a developer on Liminal Fable, working in your own git worktree. The goal above is a
> starting point: bring your own ideas, and go further or in a better direction if you see one, as
> long as it stays in the same area.
>
> - First run `git reset --hard <branch>`. Your worktree may have been created from another branch, and
>   `<branch>` is what you build on. Edit files only inside your worktree, never in the main checkout.
> - Read `AGENTS.md`, then the docs it lists for what you touch. Its design philosophy applies, and
>   so does its rule to update the docs in the same change. Its git rule does not apply here: commit
>   on your worktree's branch. Do not push, and do not touch `<branch>` or `master`.
> - Only one instance of the game may run at a time on this machine, and other developers are
>   working alongside you. Whenever you run the game in a browser, put the server and the browser in
>   one script that closes both at the end, and run it as
>   `flock -o /tmp/liminal-fable-game.lock timeout 600 node <script>`. It waits for its turn, so run
>   it in the background if the wait may be long. Serve your own worktree on a port other than 5173,
>   which may be the user's. Keep the script and its screenshots out of the repository. Use the
>   browser only when you need to see something; `docs/tools.md` explains how, and lists cheaper ways
>   to look at a model or a zone.
> - Do not test too much. Run `npm run test:quick` once, when you think you are done, and never the
>   full `npm test`. Add a test only for a new rule that nothing else would catch, and keep it to a
>   few seconds.
> - Commit work in progress on your worktree's branch now and then: a usage limit may interrupt you.
> - When you are done, squash it, leaving exactly one commit on top of `<branch>`, with a message in the style of
>   `git log`.
> - Reply with a short report: what changed, what you ran and what it showed, anything you could not
>   verify or left unfinished, and any idea worth a later round.

Then end your turn. You are woken as each developer finishes.

### 3. Integrate

As each developer finishes, cherry-pick their commit onto `<branch>` in the main checkout. The commit
is on the branch named in the agent's result.

If it conflicts, run `git cherry-pick --abort` and send that developer a message (SendMessage keeps
their context) to rebase their commit onto the current `<branch>`, resolve the conflicts so that both
changes survive, and report back.

When a developer rebased onto the current `<branch>` and ran `npm run test:quick` there, and your
cherry-pick gives the same tree (`git diff --quiet HEAD <their commit>`), it is tested: push it.
Otherwise run `npm run test:quick` once. If it fails, send the output to the developer whose
change is the likely cause, and have them bring their branch up to the current `<branch>` and commit the
fix on top, for you to cherry-pick. If the change still does not work after a couple of attempts,
take it out with `git revert` and move on: one lost idea matters less than a stuck loop. The same
goes for a developer who fails or comes back with nothing; integrate the others.

When the tests pass, `git push -u origin <branch>`. If the push is refused because the remote has moved,
run `git pull --rebase`, then push again. Never push a round whose tests fail.

Then remove this round's worktrees and their branches (`git worktree remove --force <path>`,
`git branch -D <branch>`), and only those: other worktrees may belong to other sessions. Do it after
the push, because a developer you send back to work still needs theirs.

### 4. Go on

Tell the user in two or three lines what the round added, including anything that was dropped or
could not be verified. Then, in the same turn, start the next round at step 1. The ideas in the
developers' reports are a good place to begin.

If the conversation has been summarised and these instructions are no longer in front of you, invoke
the skill again before continuing. `git log`, `git worktree list` and ListAgents show where the
round stands.
