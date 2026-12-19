---
name: sculta
description: Model, preview and check 3D shapes headlessly with Sculta (CPU renderer, no browser, no GPU). Use whenever a task needs a 3D model, such as designing, changing or looking at a piece of furniture or a prop in src/models.js, judging its proportions from several angles, or making a reference mesh, blueprint or cross-section of a shape. Not for whole rooms or levels; those come from the generator.
---

# Sculta for Liminal Fable

Sculta is a headless modeling engine with a small pipe language (`box(...) | rot(...) | move(...)`),
strict watertight checks and a CPU studio renderer. A model renders from four views in about 30 ms. That
beats headless Chromium (a few fps under SwiftShader, see AGENTS.md) for looking at one object.

## First, the rule it must not break

The game ships **no assets** (AGENTS.md, "Design philosophy"). Every model in the game is code: a `case`
in `src/models.js` that emits boxes and rods, placed by `src/details.js`. Sculta is a design and
inspection tool beside the game, never a source of game files:

- Never add `.glb`, `.obj`, `.stl`, `.png` or `.svg` output to `src/`, `vendor/`, `dist/` or `index.html`,
  and never make the game load a mesh. Write all output to a scratch directory outside the repository (your session's temp or scratch folder).
- If a task seems to need an imported or sculpted mesh in the game, stop and ask the user instead.

## Commands

Run both from the repository root. They need Node 18 or newer. The first call fetches `sculta-3d@0.4.7`
from npm; after that it comes from the npx cache.

```sh
.agents/skills/sculta/sculta <args>       # the Sculta CLI, pinned to 0.4.7 (same pin as tools/studio.mjs)
.agents/skills/sculta/preview <name> <w> <d> <h> <out.png> [flags]   # render a game model
```

`sculta spec` prints the language reference (about 500 tokens). `sculta spec --topic deform|curves|uv|remesh|scene`
covers the advanced topics. [reference.md](reference.md) is the upstream guide, with recipes and
troubleshooting. Useful `eval` flags: `--view quad|front|back|right|left|top|iso`, `--size PX`, `--draw out.svg`
(a dimensioned 3-view blueprint), `--critique` (craftsmanship lint and contact graph) and `--json`.

To look at a render, open the PNG with whatever lets you view images (an image-reading file tool, for example). Sculta's text output alone does not show what the
model looks like.

## 1. Look at a model the game already has

```sh
.agents/skills/sculta/preview desk 2 1 0.8 "$SCRATCH/desk.png"
.agents/skills/sculta/preview chair 1 1 0.91 "$SCRATCH/chair.png" --view iso --size 768
```

`$SCRATCH` stands for your scratch directory outside the repository. The names are the `case` labels in
`src/models.js`: `desk chair files cartons copier sofa bed table counter wardrobe chest display bookcase
retail shelf machine basin bath bench planter rack ladder shower hooks rib front` (grep for the current
list). Width, depth and height are in metres. In the game, width and depth are the prop's footprint in
cells × 0.5, and height is the prop's own `h` (see the props the archetypes place and `details.js`).

`tools/studio.mjs` translates the game into Sculta's frame, so treat it as the reference for the mapping:

- The game is Y-up, with the origin at the centre of the footprint on the floor and +z facing the room.
  Sculta is Z-up, so a game point `(x, y, z)` becomes `(x, -z, y)`. Sculta's `front` view therefore
  looks at the side that faces the room.
- A box `w × h × d` becomes `box(w, d, h)`. A rod (`round`) becomes a 12-sided `cyl` along its height.
  Pitch, then yaw, becomes `rot(pitch°, 0, yaw°)`.
- Colours are converted from sRGB hex. Finish 2 (metal) renders metallic and finish 3 (fabric) gets a
  softer bevel. Every other box gets a tiny bevel only for the preview.
- The random choices (wood tone, cloth colour) come from a fixed seed, 1234, so a render shows one
  variant only.

The preview shows shape, proportions, overlaps and colour. It does not show the game's baked
lighting, glass (finish 5), leaves (finish 6) or the level's fog and grade. For those, run the game.

Check the per-part report as well as the picture. A part with a surprising `size=` or `bbox=` (a
zero-thickness board, a leg that misses the floor) is usually the bug.

## 2. Design a new model, or rework one

1. Sketch it in Sculta in **metres**, Z-up, using only what `emit` can express: `box(sx, sy, sz)` and
   `cyl(r, h)` (for rods), each placed with `| rot(pitch, 0, yaw) | move(x, y, z)` and coloured with
   `| mat("name", color=(r,g,b))`. Booleans, bevels, shells, subsurf, lofts and text cannot be ported to
   the game, so use them only to explore an idea, never in the final sketch.
2. Render it with `--scene --render` (several views, then `--view iso` close up), Read the PNG and
   iterate. Put several variants side by side with `move` in one script to compare them.
3. Port it to a new `case` in `src/models.js`. Map Sculta `(x, y, z)` back to the game as `(x, z, -y)`.
   Use `box(x, y, z, w, h, d, color, finish, yaw, pitch)` (the centre and the full sizes), and `rod(...)`
   for cylinders. Size the model from `w, d, h` so that it scales to its footprint, and use the file's
   palette constants and `r.pick` / `r.range` for variety.
4. Check the port with `preview` from the same angles as the sketch. The two should match.
5. Run `npm test`. `test/render.test.mjs` checks furniture footprints, and the generator rules in
   AGENTS.md ("Rules that keep it safe") decide where a piece may stand.

Keep to the game's style: mundane, slightly worn, real-world proportions in metres. A new model is a
prop. It must not become a pickup, a marker or anything that glows to guide the player (AGENTS.md, design
philosophy 1, 2 and 5).

## 3. One-off checks

Measurements and queries such as `section(part, z)`, `clearance(a, b)` and `features(part)` run inside a
script. `--draw` writes a dimensioned blueprint. `--out x.glb` exports a mesh into your scratch directory, to inspect
or to hand to the user, never into the game. Sculta's strict mode (the default) rejects non-watertight
results. Do not pass `--no-strict` to make an error go away; fix the script instead.

## Pitfalls

- Pass `--scene` whenever a script has more than one named part. Without it, Sculta exports and renders
  only the last-modified part. `preview` already passes it.
- Prefix helper meshes with `_` (`_cutter = ...`) to keep them out of the scene.
- A primitive is centred on the origin unless it is placed. `box(1, 1, 1)` spans z from -0.5 to 0.5,
  so use `z0=0` or `move` to stand it on the floor.
- Make cutters taller than what they cut, and overlap joined solids by about 0.02 rather than letting
  their faces only touch.
- To move to a newer Sculta, change the pin in `sculta` (beside this file), in `tools/studio.mjs` and in
  `README.md` together, then refresh `reference.md` from the new package's `SKILL.md`.
