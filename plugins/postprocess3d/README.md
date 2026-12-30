# postprocess3d

Full-screen effects over a render3d scene, listed in the scene in the order they are drawn, each turned
on and off and retuned while the page runs. It has four of its own: depth of field, chromatic aberration,
a vignette, and the PlayStation's dither over too few colours and pixels.

## Why use it

Use postprocess3d for any look laid over the whole picture: a camera lens, a dream, a security camera, a
PS1 game. It works on top of whatever render3d draws, with no change to any material or model. An effect
of a game's own goes in the same list.

## How it works

postprocess3d has no row and no server half. On its first tick it reads `world.postprocess3d`:

```json
"postprocess3d": {
  "mods": { "behaviors": ["postprocess3d"] },
  "effects": [
    { "on": true, "dof": { "focus": 9, "range": 1.2, "falloff": 9, "blur": 0.018, "samples": 72 } },
    { "on": true, "aberration": { "shift": 0.008 } },
    { "on": true, "vignette": { "radius": 0.35, "strength": 0.75 } },
    { "on": false, "dither": { "bits": 5, "matrix": [-4, 0, -3, 1, 2, -2, 3, -1, -3, 1, -4, 0, 3, -1, 2, -2], "ratio": 0.25 } }
  ]
}
```

Each entry names one effect by its word, with its numbers and whether it starts `on`. They are drawn first
to last. Every number is given: one missing, unknown or out of its range throws, naming it.

| word | drawn on | numbers |
|---|---|---|
| `dof` | the light, before the bloom and the tone mapping | `focus`, metres from the camera that are sharp; `range`, metres each side that stay sharp; `falloff`, metres past those by which the blur is full; `blur`, the full blur's radius, a share of the frame's height, to 0.1; `samples`, places read round each pixel, 8 to 128 |
| `aberration` | the screen's colours, after the tone mapping | `shift`, how far red moves out and blue in, a share of the way from the middle, to 0.1 |
| `vignette` | the screen's colours | `radius`, where the dark starts, a share of the way to a corner; `strength`, how much light a corner loses, 0 to 1 |
| `dither` | the screen's colours | `bits`, the bits each colour keeps, 1 to 8 (the PlayStation keeps 5); `matrix`, the 16 offsets of the 4×4 dither, in steps of 1/255, row by row from the top left; `ratio`, the pixels drawn per canvas pixel while it is on, each a hard square, left out for render3d's own |

An effect drawn on the light is listed before every one drawn on the screen's colours.

A scene whose effects all start off draws as it would without the plugin, until one is turned on. An
effect that is off is not drawn. `dof` leaves what is in render3d's overlay, a cockpit or a held weapon,
sharp.

## Using it

1. List `postprocess3d` in the scene's `plugins` (render3d must be listed too) and give
   `world.postprocess3d`.
2. At run time, `plugins.postprocess3d.effect('vignette')` is that effect: `on` and each of its numbers,
   read and written live, each written value checked as the scene's are. `words()` is the scene's effects
   in order, and none before the first tick.
3. On a dev page, `postprocess3d.panel.ts` puts a switch and sliders for each effect on the page's lil-gui
   panel, and copies the list as JSON.

## A new effect

A plugin that brings an effect delivers its word in `<a>.postprocess3d.ts`, and the scene adds `<a>` to
`mods.behaviors`. `postprocess3d.plugin.ts`'s header says what a word's Behavior holds: where it draws, its
numbers, and the pass it makes. `Shaded` is the pass of an effect that is one fragment shader, handed the
frame so far, the size drawn, and how many metres off each pixel stands. `postprocess3d.postprocess3d.ts`
has four to read.

## Plugins it works with

- **render3d**: the effects go through its `pass` and `finish`, and the dither's resolution through its
  `ratio`. Bloom, ambient occlusion and reflections are render3d's own.
- **cel3d** is another look laid over render3d's frame, as bands and ink.

`games/demo_postprocess3d` turns each of the four on and off with a key.

## Keywords

post-processing, postprocessing, full-screen effect, screen effect, shader pass, depth of field, DOF,
bokeh, focus, blur, chromatic aberration, colour fringing, lens, vignette, dark corners, dither, ordered
dither, Bayer matrix, PlayStation, PS1, PSX, retro, lo-fi, 15-bit colour, colour banding, posterize,
pixelated, low resolution, chunky pixels, three.js, render3d, `effect`, `words`, `world.postprocess3d`
