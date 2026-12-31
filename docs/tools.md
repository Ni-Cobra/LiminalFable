# Running, testing and looking

How to run the game, the test suites and their options, the debug tools, URL parameters, headless
visual checks and the audit of the props. Part of the agent docs; start at [AGENTS.md](../AGENTS.md).

## Commands

```
node serve.mjs            # http://localhost:5173 (ES modules + worker need http, not file://)
node serve.mjs --debug    # ... with the debug tools in the page (M x-ray, C noclip, V clean view, ←/→ level)
npm test                  # generator, meshes, operator / tape / footsteps, jumps / water, climbing, doors / lamp, route finder, encounter fairness (must stay green)
npm run test:quick        # the short version: every test file on small samples, at the same time; the everyday check
npm run dist              # copies the game into dist/
node test/gen.test.mjs 14 2,3                           # larger radius, only levels 2 and 3
node test/gen.test.mjs 13 3 1234,8,99                   # ... on these seeds
node test/gen.test.mjs dump <level> <bi> <bj> [seed]    # ASCII map of the zone at a block
                                                        # (levels with storeys also print the ones above;
                                                        # ~ wading water, % water to swim in, @ over 10 m deep; NOW=1 shows
                                                        # floor depths instead, TRAPS=1 marks trap footprints)
node test/gen.test.mjs find <level> <archetype> [seed]  # blocks where an archetype occurs
node test/nav.test.mjs [radius]                         # nav.js finds a route between every pair of portals
node test/footage.test.mjs                              # the operator's body, steering, the tape chain, the clock, footsteps
node test/water.test.mjs                                # takeoff, landing, plunge, buoyancy, climb, wet lens, waves and spray
node test/climb.test.mjs [n] [seeds] [minutes]          # climbing: made-up shapes, n real walls per seed, minutes of random keys in the gym per seed
node test/getup.test.mjs [n]                             # up onto things, the hop, the picture on stairs, nobody thrown at a sill; n places in real rooms of every level
node test/ground.test.mjs                               # ground that bends: closed, drawn as walked, no jolts
node test/airport.test.mjs [seeds] [minutes]            # the airport: the body on its belts, the slide it comes by, its way out, the announcer
node --import ./test/lib/three-loader.mjs test/loose.test.mjs [seed] [n] [levels]   # walking into things: n of every kind that gives
node test/crafted.test.mjs [names]                      # the modelled props: every shape of each, its triangles, size and memory (docs/models.md)
node test/seen.test.mjs [views]                         # nothing that can be seen is left out of what is drawn; the pace on made-up devices
node test/assist.test.mjs                               # finding doors, the camcorder's lamp, the happenings, the lamps in a chase, the fast-forward mark
node --import ./test/lib/three-loader.mjs test/monster.test.mjs [n] [levels] [players]   # simulated encounters (players: only these, e.g. flee; 60 3 flee is a sample to trust, 5 minutes)
VERBOSE=1 node --import ./test/lib/three-loader.mjs test/monster.test.mjs 4 0  # ... one line per encounter
BAKED=1 node --import ./test/lib/three-loader.mjs test/monster.test.mjs 32 0,1 meet   # how long until somebody exploring meets the creature, how far off, how near the middle of the picture (BAKED: with the real light, which it chooses its places by)
node --import ./test/lib/three-loader.mjs test/bench.mjs [levels] [seeds]      # how long the world takes to come (not a test)
node test/lib/coplanar.mjs <level> [seeds] [blocks] [parts]   # faces that lie in one place and flicker, by archetype, with the worst of each (blocks: how far round the start; parts: the boxes of props and trim too)
node test/play.mjs [levels] [seeds] [options]           # plays the game, src/main.js and all, without a screen: how far it gets and what goes wrong (not in `npm test`)
```

### Playing it through

`test/play.mjs` plays the game: `src/main.js` itself runs in Node, in a browser that is not one (`test/lib/browser.mjs`: the DOM, WebGL, Web Audio and workers, as far as
the game asks), and somebody who knows the way (`test/lib/pilot.mjs`: routes from nav.js) walks it from the first tape to "thank you for playing" with nothing but
key presses and mouse travel, or arrows, drags and taps. Six levels take 7 minutes of tape and 3 to 6 minutes here; levels asked for by number are each played by themselves.

```
node test/play.mjs all 1234,7 --jobs=2         # the whole game on two seeds; `--touch`: with a phone
node test/play.mjs all 1234 --near             # put down fifteen metres before every way out (in the sports centre, one of another floor): does every one end, and the next level begin? (a minute; `test:quick` does level 6)
node test/play.mjs 0,1,2,5,6 11,12 --mischief  # pauses (nothing recorded may move in one), a hidden page, a telephone, a turned phone, standing still, the creature, wrong turns
node test/play.mjs 1,5,6 301 --lost --wander=15   # a quarter of an hour one way, off the path again and again: is there a way on from everywhere, and what grows?
```

The other options are at the top of the file (`--ff`, `--kill`, `--noworkers`, `--sound=blocked`, `--loops=5`, `--latency=400`, `--v`, `NODES=1`). It fails on anything thrown, on
anything caught by `aside` (main.js), on a number that is not one reaching the shaders or the sound, on what Web Audio would refuse, on a picture that stays black, a level that never comes, a body in a wall or out of the world, and if
they do not get out in time. "no further at ..." only says that this player had trouble there and found another way; the same place on every run is worth a look (in the gym it is mostly them).
What it cannot tell: how anything looks or sounds, what the GPU does, and how fast a real browser is. The clock is the page's own and waits for the workers, so a run can be repeated.

`test/bench.mjs` runs the game's own `Chunks` with its workers as threads of Node, without a screen: the time until a level
can be entered and until all of it is there, processor time, what each arrival and each `update` cost the main thread, and how near
the edge of the loaded world comes to somebody running. The upload to the GPU is not in it, and wall times move by a third with whatever else the
machine is doing, so compare two versions one after the other, more than once. A change that is only meant to be faster must
leave every array of every block byte for byte the same: hash them before and after.

Debug tools (`src/devtools.js`, only when the server runs with `--debug`, which sets
`window.__DEVTOOLS` in the page): **M** draws the creature (body and every leg bone) and the exits
through walls, with a status line in the corner; **C** toggles noclip (move keys along the view,
Space up, X down, Shift fast; no fog, the creature waits). **V** toggles a clean view of the
resolved scene at the current rendering resolution, with reflections, simple tone mapping
and the same lens pose. It skips the camcorder, tape and deck passes. **←/→** load the previous
or next level. M, C and V go by the letter typed, so they work on AZERTY too. They are not part of the game: keep
them out of it (and `--debug` is not the same thing as `?debug=1`, which is for automation).

In the game itself, while paused, pressing the same arrow three
times running (←←← or →→→) loads the previous / next level (`skipKey` in main.js). It is not
shown anywhere. On a touch screen the fast-forward mark at the top right goes to the next level.

URL params: `?seed=N` fixes the world (and every "next footage" after a death; without it each
tape is a new world), `?level=0..6` picks the level by its number (5 is the playground and 6 the airport, played after 3; 4 is the estate, which the game itself no longer leads to), `?monster=0` keeps the creature away,
`?debug=1` plays without pointer lock and is meant for automation: the operator is on their feet at once, unless
`&opening=first` (or `next`, `upright`, `side`, `dropped`, `carried`) asks for a beginning of a tape (`src/opening.js`). `?stats=1` shows small figures in the bottom right corner, made for a screenshot of a phone with no computer beside it
(`src/stats.js`, loaded only then): frames in the last second and the worst of the last ten, script time a frame, the size of the scene and of the screen, the pace (ms from one picture to the next, the rate of the screen, which step of `SCALES`, when it tries the next one up: pace.js), what the GPU spends on each pass
(where the browser says), draw calls and triangles of all passes, how many loose things are awake (and near), what most of the triangles are (`m.`: in a mirror), the modelled props (how many in how many calls, of how many *parts*: a model at a level of detail; their triangles; the models of the level, how many of them stand nowhere any more (`idle`), how many of the places there are taken by all levels, how much of its library is used and held, and the volumes of light; then those with the most triangles in the picture: which, how many, of how many of them), blocks seen of those there, and waiting,
level, zone, seed and position, what was left out because it went wrong (`BROKEN`: `aside` in main.js), and the sound: state and rate of the context, latency (own + device, ms), gaps heard, how much is being left out (`shed`, 0 to 3), how often it was made again, sources (always there + one-shots), the rooms
and the creature's voice if they are on. `window.__game` exposes
`state, footage, player, handheld, chunks, audio, keys, touch, logic, monster, voice, TUNE, camera, renderer, scene, post, water, ballpit, toys, loose, cargo, boarding,
canvas, osd, lamp, ahead, happenings, failing, broken, ending, keeping, nearestExit(), tp(x, z, yaw, pitch), loadLevel(n), finish(), summon(dist, behind),
pause(), resume(), restart(), again()`. `summon` puts the creature in front of (or behind) the player; it still has
to be looked at before it chases.

To see the end without waiting for it: `boarding.update(1 / 30, nearestExit().e, player, chunks)` in a loop takes the aircraft on to any second of it (`boarding.t`), once the player stands in the cabin (`nearestExit().e` has `aisle` and `aboard`).

**Finding out what costs what on a phone**, by the address alone. `?off=` leaves parts of the picture out, any of them with commas between: `mirror` (reflections), `props` (everything but walls, floors, water and balls), `shade` (the walls'
long shader: only their light is left), `scene` (all of it: what remains is the cost of the camcorder), `bloom` (its blur), `contact` (contact shading), `tape` (the colours go wrong), `msaa`, `multi` (every part of the props a call of its own, for a phone whose multi-draw is slow or wrong), and `hide` (draws what is behind walls as well, as it once was).
`?lines=400` fixes how many lines the scene is drawn at, `?fps=30` how many pictures a second; both stop the pace from changing anything by itself. Take a screenshot with `?stats=1&level=3&seed=1234` standing at the start, then the same with one thing off.
If `off=shade` or `lines=288` helps a lot, it is the pixels; if `off=props` does, the corners; if `off=mirror` does, everything drawn twice; if nothing does, look at `script`. What works is remembered in `localStorage` (`liminal-fable-pace`).

`happenings.force('row')` (any name in `happens` in worldgen.js) makes that happening take place as soon as there is somewhere for it near the player.

Headless visual checks work with Playwright's Chromium and software GL
(`--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader`). It is very slow (a few
fps), so allow long waits. To look at a far place: set `player.x/z`, wait for chunks to load,
then call `tp()` (it returns false while chunks are missing). Do not leave the player inside
solid matter between those steps for long — collision will slide it away.

To see what a phone does that takes its GPU away: `const x = __game.renderer.getContext().getExtension('WEBGL_lose_context'); x.loseContext(); setTimeout(() => x.restoreContext(), 1500)`. The page begins again, paused, on
the same tape where they stood (`cutOff` in main.js).

**Never let headless Chromium take pointer lock.** It leaks around 100 MB a second once it has the
mouse (even on a blank page) and has taken a WSL machine down. `?debug=1` never requests it;
keep it that way, and run a memory watchdog around long headless sessions.

Audio cannot be verified headlessly beyond "no errors"; say so rather than claiming it sounds right. What can be measured can be: give
`GameAudio` an `OfflineAudioContext` (put it in the place of `window.AudioContext`), call `update` and `record` from `ctx.suspend(t)` every 50 ms, and look at
the level at the mic (`audio.heard`), the peak and the octave bands of the result against the same level with nothing in it.

## The props

```
node tools/audit.mjs chair desk:1            # a sheet for every shape of a prop (or that one): from three sides, off the tape at 1.5 m and at 6 m beside somebody 1.75 m tall, by the light of the lamp alone
node tools/audit.mjs 0                       # every prop of a level, most common first: the figures, and one picture of each on one or two sheets (about a minute)
node tools/audit.mjs all --figures --md      # every level, only the figures, as a table (seconds; no browser)
node test/crafted.test.mjs [names]           # every shape of every crafted prop: triangles, size, memory
```

`--out=DIR` (`audit` in the working directory otherwise: keep it out of the repository), `--level=N` (whose floor, walls and light), `--seed=N`, `--size=WxDxH` (a prop made to measure, at that size). With `name:shape`, a prop that is split into parts is shown as that one shape of a part, whole. The room it stands them in is `tools/audit-page.js`: the game's own materials, props, haze and camcorder, round one lamp; it is not
the game, and takes a few seconds to start. The figures: *a block*, how many there are to a block of the level; *triangles* near by and further off; *boxes*, how much of an old model is nothing but boxes; *flicker*, the area where faces of two parts
lie in one plane (z-fighting); *open*, edges with nothing on their other side; *floating*, parts that touch no other and not the floor; *inside out*, closed parts whose faces look inwards (it says where, as it does for what flickers); *under*, how far it reaches below the floor. At the end: what is over its budget, and with a level how many models it has round the start and how many MB they are. What a prop must have is in [models.md](models.md), what each of them is like in [props.md](props.md).
