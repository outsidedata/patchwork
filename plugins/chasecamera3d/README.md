# chasecamera3d

A third-person camera for render3d: the camera held on one row in a rigid orbit about it, from the
row's own `pos`, `lift` and `look { yaw, pitch, dist, side? }`.

## Why use it

Use chasecamera3d for a third-person game: a character, a car or a ship the camera sits behind, an
over-the-shoulder view with the body off the middle of the screen, orbited by the mouse or stick.
The camera moves exactly as the row does, so it is as smooth and as predicted as the row is, and
every seat sees the same framing from the same fields.

## How it works

It has no row, no prefab and no server half. Every frame, in its `tick`, it reads the followed row
from this frame's rows and places render3d's camera:

- the pivot is `pos` raised by `lift`, and moved `side` metres to the right of the way `yaw` looks
  when the row gives a `side` (over the shoulder);
- the eye is the pivot plus `dist` times (−sin yaw·cos pitch, sin pitch, −cos yaw·cos pitch);
- up is world up, and the camera looks at the pivot.

No easing and no smoothing of its own. Anything that should turn or rise gradually (a lock-on's yaw, a
crouch's pivot, a zoom) is a field of the row that its rule moves at a rate, and the camera sits on
that field. A camera that shakes on a body that shakes is fixed in the body.

## What stands in its way

With no `reach` mod named the camera goes through whatever is there. A scene that wants it kept out of
the shapes and off the ground names them:

```json
"chasecamera3d": { "radius": 0.3, "step": 1, "mods": { "reach": ["shapes3d", "terrain3d"] } }
```

The eye is a ball of `radius` metres, and it travels two segments, each of which a mod may shorten: the
shoulder, from the body's own pivot the `side` metres to the right (so a body against a wall does not
put its shoulder in it), and the arm, from that pivot out to the eye. A `reach` mod is `reach(plugins,
from, dir, far, k)`: how far along the unit `dir` the ball goes before it touches what the mod knows of.
The camera takes the least of every mod's answer. It is not eased: where the row's eye would be inside a
wall the camera is at the wall that frame, and back at the row's eye the frame it is clear. Keep `radius`
under the body's own, so the pivot is not in what the body stands against. `step` is the metres a line
over the ground is walked at, for terrain3d's mod. With mods named, a `radius` or a `step` that is not
above 0 throws.

It places the camera only while `render3d.claimed()` is empty, and never claims it, so a cutscene
holding the camera keeps it, and the frame it lets go the camera is back on the row. Before
`follow`, or on a frame without the followed row, the camera stays where it was.

## Using it

1. List `chasecamera3d` in the scene's `plugins` after `render3d` (whose first tick makes the camera
   from its prefab). Listed before it, or with no render3d camera, its tick throws.
2. Give the followed row `pos`, `lift` and `look: { yaw, pitch, dist, side? }`, and have its rule move
   `look` from the seat's mouse or stick.
3. From the seat's own actor's setup, call `plugins.chasecamera3d.follow(row.id)`.
4. `plugins.chasecamera3d.eye()` is `{ pos, dir }`, where the camera stands and the way it looks,
   whoever placed it: what a crosshair, an aim ray or a hitscan shot from the screen centre reads.

## Plugins it works with

- **render3d**: the camera it places, and `claimed()`, which tells it when someone else holds the
  camera.
- **shapes3d**: `shapes3d.chasecamera3d.ts` (`reach`), the camera kept out of its boxes, cylinders,
  planes and hyperplanes. It is not listed in `plugins`; the scene names it in the mods.
- **terrain3d**: `terrain3d.chasecamera3d.ts` (`reach`), the camera kept a radius over the land. Unlike
  shapes3d it has a browser half, so a scene that names it lists `terrain3d` too.
- **cutscene**: claims the camera while it plays, and chasecamera3d gives way.
- **player**: the seat's own `player` row is what it usually follows, the row's rule moving `look`
  from the seat's mouse or stick.
- **pancamera** and **roomcamera** are the 2D cameras.

## Keywords

camera, third-person camera, chase camera, follow camera, orbit camera, over the shoulder, OTS,
shoulder cam, pivot, yaw, pitch, distance, zoom, look, mouse look, free look, render3d camera,
claimed, cutscene camera hand-off, eye, crosshair ray, camera collision, camera through walls, camera
through the ground, camera clipping, spring arm, `follow`, `eye`, `reach`, `world.chasecamera3d`
