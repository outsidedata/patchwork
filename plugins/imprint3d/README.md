# imprint3d

Soft ground on the land round the camera, snow, sand or mud, that whatever stands on it presses into: a car's
wheels leave ruts, a body's feet leave prints, and each print fills back in over time. It is the land itself:
terrain3d draws it, its own surface pressed down where something has pressed it and moved nowhere else, so there
is no second surface and nothing to see where imprint3d's window ends. It is grass3d's trampling made into ground: the
same window of land held round the camera, the same things gpgpu3d holds pressing it, each as the plugin that
owns its word says. It has no row and nothing goes down the wire: every seat draws the same ground from the same
land.

## How it works

**Shared half (`imprint3d.sim.ts`).** No row. The scene's numbers and their check, the window of ground held
round the camera, and `fill`, which reads a block of that ground off the land.

`world.imprint3d`:

- `grounds`: the name in the scene's loader catalogue of the grounds file, a `json` entry with `preload`.
  Every number of the soft ground is in that file.
- `mods`: `land` (required: `terrain3d`), `pressed` (optional: `gpgpu3d`, the things that may press the
  ground) and `behaviors` (optional, a list: `box3dvehicle`, `walker`, `anim`), how a thing of each word
  presses it. A thing of a word none delivers presses nothing.

The grounds file:

- `budget`: milliseconds a frame the page fills ground in where it has no workers.
- `reach`: metres from the camera the soft ground is held to; `fade`, the metres inside it over which a print
  fades out.
- `share`: metres between the points each ground's share is read off the land record at, blended between them.
  The land's height is read at every lattice point; the rules over the land record cost most of a block, and
  change over metres, not centimetres.
- `grounds`: name to a ground, each on the same land.

A ground:

- `rules`: ramps over terrain3d's land record (`height`, `slope`, `wet`, `layer:<name>`, …) multiplying the
  share of the land it covers, times the painted surface's `cover`.
- `depth`: metres it lies over the land where it covers all of it.
- `soft`: lattice points round a print its edge is spread over, 0 a sharp edge.
- `recover`: seconds a print takes to fill most of the way back in (it fills as exp(−age/recover)).

How a ground looks is terrain3d's: a ground layer of the land by the same rules.

**Browser half (`imprint3d.plugin.ts`, `imprint3d.glsl.ts`).** Each `afterTick`:

- **The ground** round the camera is held in float textures in blocks of 32 × 32 lattice points, the land's
  `cell` apart (terrain3d's finest ring): each point's height, when it was last pressed and how far, and each
  ground's share. The window moves a block at a time and only the blocks coming into it are filled, nearest
  first, in a pool of imprint3d's own workers (`imprint3d.worker.ts`, `imprint3d.blocks.ts`), or on the page
  within `budget`. A new version of the land fills every block again; what was pressed stays pressed.
- **Pressing**: each thing the `pressed` mod holds presses every lattice point its word's `under` says it is
  over, handed the `cell`, since a point stands for the cell round it: where its underside is below the
  ground's top, the point is pressed down to it, never below the land.
- **The bend**: terrain3d's Bend (`terrain3d.plugin.ts`, Bends), `bend()`, GLSL that moves terrain3d's drawn
  surface down at a ground point by what is pressed out of the ground there, spread over `soft` points, filled
  back in by `recover`, never more than the ground is thick there (Σ share·depth), and thinned to nothing over
  the last `fade` of the reach, so a print far off fades out. Unpressed, it moves nothing: the land is never
  raised, so nothing marks where the window ends. The lift is worked out once a frame for every lattice point
  in a pass of imprint3d's own into a texture, which the bend reads filtered. terrain3d moves every vertex by it
  and tips the ground's normal by its slope at every pixel, so a print is sharp between vertices and the
  ground's own look, lights and shadows follow it. Its uniforms are made once and kept, so terrain3d's material reads the same
  objects whatever is made again under them.
- **Prepared places**: a place terrain3d prepares is filled ahead, and `ready()` says whether it is;
  terrain3d waits on it through `imprint3d.terrain3d.ts`.

It hands out `bend()`, `ready()`, `blocks()` and `at(i, j)` (the ground held at lattice point (i, j)).

A dev page tunes every number of the grounds file with imprint3d's panel, `imprint3d.panel.ts`:

```js
import { panel as imprintPanel } from '#plugins/imprint3d/imprint3d.panel.ts'
const imprint = imprintPanel(gui)
// each frame
imprint(page.client?.plugins)
```

## Using it

1. List `imprint3d` after `terrain3d` and `gpgpu3d`, and before `render3d`, with `loader`.
2. Write the grounds file in the game's `assets/` and list it in the scene's catalogue.
3. Give `world.imprint3d: { "grounds": "grounds", "mods": { "land": "terrain3d", "pressed": "gpgpu3d",
   "behaviors": ["box3dvehicle", "anim"] } }`, and gpgpu3d the things:
   `"gpgpu3d": { "reach": 60, "mods": { "things": ["box3dvehicle", "anim"], "behaviors": ["box3dvehicle", "anim"] } }`.
   A walking body as walker hands it is a `cylinder` (`walker` under imprint3d's `behaviors`, `shapes3d`
   under gpgpu3d's); a body's capsules, anim's, motion3d's or puppet3d's, are a `capsule` (`anim`).
4. Give terrain3d the bend, `world.terrain3d.mods: { bends: ['imprint3d'] }`, and for a prepared place to wait
   on the ground, `ready: ['imprint3d']` beside it.
5. Give the land a ground layer for each ground, of its maps, by the same rules, with an `edge` of 1, so the
   layer fades in over the rules' ramp as the ground's thickness does.
6. A print is as fine as the lattice: draw terrain3d's finest ring fine enough for a foot (demo_imprint3d's is
   `{ "reach": 16, "seg": 512 }`, a point every 0.0625 m).

## Plugins it works with

- **terrain3d**: `terrain3d.imprint3d.ts` (`land`) is the land it lies on, its lattice and its workers' land;
  `imprint3d.terrain3d.ts` is terrain3d's `bends`, which draw it, and `ready` for prepared places.
- **gpgpu3d**: `gpgpu3d.imprint3d.ts` (`pressed`) is the things that may press it.
- **box3dvehicle**: `box3dvehicle.imprint3d.ts` (`behaviors`) is how a `hyperbox`, a car's body or wheel,
  presses it.
- **walker**: `walker.imprint3d.ts` (`behaviors`) is how a `cylinder`, a walking body, presses it.
- **anim**: `anim.imprint3d.ts` (`behaviors`) is how a `capsule`, a body's limb or foot, presses it.

## Keywords

snow, sand, mud, soft ground, deformable ground, deformable terrain, footprints, tyre ruts, tracks, trample,
prints, fill in, bend, `world.imprint3d`, grounds file, `bend`, `ready`, `blocks`, `at`
