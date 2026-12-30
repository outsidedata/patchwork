# A pro-ng kit plane, from the library to flying it

Everything about a plane lives in the library, in one place per plane. The flight game (`games/flight`) only names
the planes it flies. Bringing in a plane takes three steps: name it, bake, pick it.

## Where everything is known

In the library's `pro-ng/kit/aircraft/planes/`:

- `PARTS.md`: one table of every plane against every part it has.
- `can_fly.mjs`: reads PARTS.md and prints every plane, true or false, for whether it can fly.
  `node pro-ng/kit/aircraft/planes/can_fly.mjs`. What a plane needs to fly is in `can_fly.json` beside it:
  - roll: ailerons, or a moving tail with no ailerons (the F-14)
  - pitch: an elevator, canards, or ailerons with no tailplane (elevons, the SR-71)
  - yaw: a rudder
  - the engine list with positions
- `<plane>/<plane>.py`: the plane itself. Its `<plane>_engines` list is each engine's name, position and `rear`, where
  its exhaust leaves it, and, for one on a nacelle that tilts, the `hinge` it tilts about. The cut writes it into `things.json`, and the bake reads it from there.
- The plane's wing tips: noted as its shell or lifting surface is built (`kit/aircraft/wing_tips.py`), and written into
  `things.json` as `tips`.
- `<plane>/<plane>.flight.json`: the plane's flight sheet, with everything the game flies and draws it by:
  - `airframe`: its published weight, thrust, wing area and span. The handling numbers are marked as estimates in
    `estimated`.
  - `gear`: `retract`, the seconds its gear takes to go up or down, only drawn.
  - `measure`: its `spinner`, the propeller bone its attitude is measured by, for a plane with one.
  - `draw`: its `cg`, and the clips that move its surfaces, gear and propellers. A plane whose nacelles tilt has the clip that
    tilts them here too, moved by `forward`, how far ahead its engine points (the V-22's).
  - `start`: its speed and throttle in the air.
  - `sources`: where each figure came from.

A number tuned by flying is changed in the plane's flight sheet, never in the game.

## Bringing in a plane

1. Name it: add `games/flight/assets/planes/<plane>.kit.json`, the plane's kind with the keys from its
   `studio.defaults.json`:
   `{ "buildings": [ { "kind": "aircraft/planes/<plane>/<plane>", "name": "<plane>", "place": [0, 0], ... } ] }`
2. Bake: `yarn bake flight --skip anim`. For every named plane, the bake reads its flight sheet and does the rest:
   - builds it as an item of item3d's (`items/<plane>.glb`), which draws it and burns its own effects on it, its lights
   - measures its attitude
   - writes its engines and its wing tips, which flight3d throws effects from (README.md, Effects)
   - writes how it stands on the ground, `gear.stand` from its `cg` and `gear.sit` from its attitude (README.md, Takeoff
     and landing)
   - writes its entry into every scene that flies it, and its drawing entry into `flight.json`
   - gives it a start in the air in the `damage` testbed
   A named plane with no flight sheet stops the bake, naming it.
   Its engines throw the turbofan effect until the plane is given its engine type, one line in `flight3d.engines.json`
   beside this file (README.md, Effects).
3. Fly it: `yarn dev`, open `games/flight/dev.html?scene=damage`, and pick it from the panel's `plane` list.

A plane goes on the main game's pick screen only when `planes/<plane>.menu.views.json` and a `menu.planes` card are
added for it. Helicopters (the Huey) keep their own entries in `kit.measure.ts`'s `HELICOPTERS`.

## Engines in flight

Each engine's `side`, how many metres right of the middle it is, is used for damage. A lost engine takes its share
of the thrust, and the plane swings toward the dead side.
