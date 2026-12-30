# imprint3d

The imprints things leave in snow, sand and mud: a foot leaves the shape of its own sole, a tyre its tread, a body
that falls lies in a print of itself. Each fills back in over time. The ground itself is pressed down; it is never
raised, so untouched ground looks as it did without imprint3d.

terrain3d says where the ground is soft and how deep, and stands everything on the firm ground under it, so a foot or
a wheel is down in the snow. imprint3d keeps the imprints and draws them into the ground. It has no row and nothing
goes down the wire: every page keeps its own.

## How it works

**The list (`imprint3d.sim.ts`).** Every imprint in the world is kept in one list, wherever the camera is, up to
`most`, the oldest going first. So imprints are still there when the camera comes back, and bodies out of sight leave
them too. A foot prints where it is planted, a wheel lays one strip as it rolls, and what lies in the ground prints
where it lies. A print is never deeper than the ground is soft, the deeper of two shows, and nothing fills in under
what still stands in it.

**The page (`imprint3d.plugin.ts`, `imprint3d.glsl.ts`).** The list is drawn into square maps of the ground that follow
the camera, the finest near it. As the camera moves, only the ground that comes into a map is drawn. terrain3d reads
the maps through its `bends`: near the camera its surface is moved down into the prints, and out to the last map they
are shaded.

**The undersides (`imprint3d.shapes.ts`).** `feet` reads a model's own sole off its skin, once; `limb`, `box` and `disc`
are the rest. A plugin that has things hands them over in its own `<plugin>.imprint3d.ts`.

`world.imprint3d`, whose every field is in the header of `imprint3d.sim.ts`:

- `maps`: `[{ reach, cell, fade }]`, finest first, metres. A foot wants a `cell` near 0.0125.
- `moves`: metres from the camera out to which the ground is moved and not only shaded.
- `most`: imprints kept.
- `still`: metres a second under which a foot is planted.
- `mods`: `land` (`terrain3d`) and `contacts`, a list of the plugins whose things press the ground.

A number that is wrong or a mod that is missing throws, naming it.

## Using it

1. Make a ground soft: in terrain3d's field file give its layer `"soft": { "depth": 0.18, "recover": 120, "edge": 0.03 }`,
   and `analysis` a `softStep` (`plugins/terrain3d/README.md`). Depth and edge are metres, recover seconds.
2. List `imprint3d` after terrain3d and every plugin in `contacts`, and before `render3d`.
3. Give the scene:

   ```json
   "imprint3d": {
     "maps": [{ "reach": 12, "cell": 0.0125, "fade": 2 }, { "reach": 48, "cell": 0.05, "fade": 8 }],
     "moves": 24, "most": 20000, "still": 0.6,
     "mods": { "land": "terrain3d", "contacts": ["box3dvehicle", "anim"] }
   }
   ```

   and terrain3d `"mods": { "bends": ["imprint3d"] }`.
4. Give each kind of body its feet, the ankle's bone and the toes':
   `"feet": [{ "from": "LeftFoot", "to": "LeftToeBase" }, { "from": "RightFoot", "to": "RightToeBase" }]`, on
   `world.anim.kinds.<kind>`, `world.motion3d.kinds.<kind>` or `world.puppet3d.feet.<kind>`. A body that can lie limp
   gives `capsules` too.
5. Draw terrain3d's first ring fine enough to take the shape of a foot: `{ "reach": 8, "seg": 512 }` is a point every
   3 cm.

To judge imprints, look at them on a checkerboard with the shadows off, as demo_imprint3d's `dev.html` does: a texture
or a shadow hides whether the ground is pressed where it should be.

A dev page tunes `world.imprint3d` with `imprint3d.panel.ts`:

```js
import { panel as imprintPanel } from '#plugins/imprint3d/imprint3d.panel.ts'
const imprint = imprintPanel(gui)
// each frame
imprint(page.client?.plugins)
```

`plugins.imprint3d` hands out `prints()`, `at(x, z)` (metres pressed there now), `drawn(plugins, x, z, map)` (the same
read back off a map, for a dev page), `counts()` and `bend()`.

## Plugins it works with

- **terrain3d**: `terrain3d.imprint3d.ts` (`land`) is the ground, how soft and how high; `imprint3d.terrain3d.ts`
  (`bends`) is the imprints in it.
- **box3dvehicle**, **anim**, **motion3d**, **puppet3d**, **walker**: `<plugin>.imprint3d.ts` (`contacts`), each its own
  things: wheels and a car lying on its body; feet, and limbs of a limp body; a round foot for a walker with no model.

box3dvehicle's `look.tracks`, the dark marks tyres leave on hard ground, are particles and have nothing to do with this.

## Keywords

imprints, footprints, tyre tread, ruts, snow, sand, mud, soft ground, deformable ground, prints, sole, `soft`, `maps`,
`contacts`, `feet`, `world.imprint3d`
