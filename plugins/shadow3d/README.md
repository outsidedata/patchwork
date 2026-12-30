# shadow3d

Every shadow of the sun, in one depth map of its own cut into parts. Each part is a square of the map with a box of
its own along the sun, and each is drawn only as often as what it holds changes: what moves near the camera every
frame, what never moves only when the camera has gone far enough or the sun has turned, the hero alone in a small
sharp box, and, in a room with windows, the sun let in through them. It has no row and nothing goes down the wire.
The sky's own shadow is off: the sun casts through shadow3d alone.

## Why use it

One sampler for the sun, whatever it casts. A box of 500 m on a 2048 map puts a texel every 24 cm and is redrawn every
frame; here the near box holds what moves round the camera at 3 cm a texel, the far box what never moves, drawn again
only when the camera crosses `step` metres, and the hero its own 0.5 cm a texel.

## How it works

**Browser half (`shadow3d.plugin.ts`).** The whole plugin. Its header is the reference.

`world.shadow3d`, every key required, each number in its range, checked on the first frame:

```json
"shadow3d": {
  "map": 4096,
  "parts": {
    "near": { "at": [0, 0], "texels": 2048, "half": 30, "near": 1, "far": 200, "bias": -0.0003, "normalBias": 0.03, "blend": 4 },
    "far": { "at": [2048, 0], "texels": 2048, "half": 60, "near": 1, "far": 200, "bias": -0.0003, "normalBias": 0.03, "step": 10, "turn": 0.02 },
    "hero": { "at": [0, 2048], "texels": 1024, "half": 2.5, "near": 0.5, "far": 60, "bias": -0.0003, "normalBias": 0.01 },
    "room": { "at": [1024, 2048], "texels": 1024, "near": 0, "bias": -0.0003, "normalBias": 0.03 }
  },
  "mods": { "sun": "skydome3d", "hero": "anim", "room": "world3d", "still": ["terrain3d", "world3d"] }
}
```

The parts, each made only where `parts` gives it:

| Part | Holds | Drawn |
|---|---|---|
| `near` | everything that casts but the hero, round the camera | every frame the sun gives light and the camera is in no room |
| `far` | what never moves (`userData.moving` not true) but the hero, round the camera | when the camera has gone `step` metres, the sun turned `turn` radians, or a `still` mod's number changed |
| `hero` | the hero alone | every frame the sun gives light and there is a hero |
| `room` | everything that casts, in the box of the room the camera stands in | every frame the camera is in a room with a way out to the sky |

`at` and `texels` are the part's square of the map; two that overlap, or one that runs off the map, throw. `half`,
`near`, `far`, `bias` and `normalBias` mean what they mean in a sun's shadow block. `blend` is the metres in from the
near box's edge over which the far part takes over, so no line shows where it ends.

The mods, each listed before `shadow3d` in `plugins`, and `render3d` after it:

- `sun`: the plugin that hands the sun's DirectionalLight, `skydome3d.shadow3d.ts` or `environment3d.shadow3d.ts`.
  It must cast no shadow of its own (skydome3d's `world.skydome3d.off` holding `"shadow"`, environment3d with no
  `sun.shadow`); one that does stops the page, naming the line.
- `hero`: the plugin that hands the root of the hero's drawing: anim's (`anim.shadow3d.ts`, the body of the seat's own
  row) or a game's own, as mech's `legs3d.shadow3d.ts`. Given exactly when `parts.hero` is.
- `room`: world3d's (`world3d.shadow3d.ts`), the room the camera stands in while it has `outside`, and the sun's light
  let in through it. Given exactly when `parts.room` is.
- `still`: the plugins whose number changes when what stands still has changed: terrain3d's (`terrain3d.shadow3d.ts`,
  a ring made) and world3d's (the place built, what it draws changed, or a door come to rest). Given exactly when `parts.far` is.

Every dressed material that takes light reads the one map, `uShadow3dMap`, one texture slot. The splice takes away
the share of the sun the parts hide, the near mixed into the far over `blend`, and in a room with windows adds the
light let in where the room's part says it lands.

**Panel (`shadow3d.panel.ts`).** Three lines on any dev page:

```js
import { panel as shadowPanel } from '#plugins/shadow3d/shadow3d.panel.ts'
const shadow = shadowPanel(gui)
// each frame
shadow(page.client?.plugins)
```

The `shadow3d` folder holds `shadows` on or off, `show boxes` (every part's box as a yellow wire), a folder for each
part with `drawn`, how many times it has been drawn, and its numbers written live into the page's `world.shadow3d`,
and a copy button.

## Where to try it

demo_lighting's dev page, the light lab: the sun room, the rooms with no window, the land and the rings round it.
mech's dev page on `?scene=beats`.
