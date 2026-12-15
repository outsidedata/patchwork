# swimmer3d

A kinematic body that swims, flyer3d for the water: it moves freely between the bed and the surface,
rises and sinks at set rates, floats up to the surface when it asks nothing up or down, rides the
surface's swell, turns and banks into its turns, pitches with its rise and sink, and seeks a point in
the water. A row that walker also has numbers for is walked on land and swum once the water is deeper
than its wade. It runs the same on the server and a predicting page.

## Why use it

Use swimmer3d for anything that swims: fish, eels, a gator, an otter, a seal, a diver. A body that
lives on land and in water, a gator going down the bank into a pond and back out, walks on walker
and swims on swimmer3d with one call a step (`move`). For a boat that floats on the waves and nothing
more, ocean3d's `floatAt` is enough.

## How it works

swimmer3d has a server half only, and no row. `world.swimmer3d.kinds` is the table of kinds whose rows
swim; each entry is `radius`, `accel`, `turnRate`, `turnMax`, `rise`, `sink`, `buoyancy`, `float`,
`clearance`, `span`, `bank`, `bankMax`, `pitch`, `pitchMax`, `lean` and `seekSpeed`. A row swims as the
kind its `as` names when it names one. `check` throws naming the kind and the field of a number out of
range.

A swimming row carries `pos` (its belly), `yaw`, `vel` (y up), `grounded` (always true while it swims, so
anim plays it in its gears), `speed`, `afloat` (on the surface), `pitch` and `roll`; its rule sets
`want`, [x, y, z] or walker's [x, z] (asking nothing up or down), and `face`.

The water is handed in: `{ bed(x, z), depth(x, z), surface(x, z, span) }`. `waterOf(w)` makes it from
the scene's mods, `world.swimmer3d.mods: { bed, depth?, surface? }`, once per truth. With no `surface`
the water is still, at bed + depth.

- `swim(me, w, dt, water)`: `vel` eases toward `want` (up held within `sink` and `rise`, toward
  `buoyancy` when it asks nothing up or down), `yaw` turns, the body moves, and its height is held in
  the water there: from the bed's `clearance` up to `float` under the surface. Afloat and not asking
  down, it rides the surface as the swell moves it, and leans with the swell's slope.
- `seek(me, w, goal, arrive, water)`: swims straight at the goal at `seekSpeed`, its height held in the
  water there, and hands back true within `arrive`.
- `move(me, w, dt, water)`: with `world.swimmer3d.mods: { wade: 'walker', walk: 'walker' }`, walks the
  row on walker's ground while the water where it is and a `radius` ahead of it is no deeper than its
  walker kind's `wade`, and swims it otherwise, writing `swimming`. With neither named it is `swim`.
- `numbers(me, w)`, `kindOf(me)` and `columnOf(k, water, x, z)`.

## Using it

```json
"world": {
  "swimmer3d": {
    "kinds": {
      "gator": {
        "radius": 0.5, "accel": 2, "turnRate": 3, "turnMax": 2, "rise": 0.6, "sink": 0.6,
        "buoyancy": 0.3, "float": 0.25, "clearance": 0.1, "span": 1.2, "bank": 0.1, "bankMax": 0.2,
        "pitch": 0.3, "pitchMax": 0.3, "lean": 4, "seekSpeed": 1.2
      }
    },
    "mods": { "bed": "terrain3d", "depth": "terrain3d", "surface": "ocean3d", "wade": "walker", "walk": "walker" }
  }
}
```

swimmer3d is not named in `plugins`: it has no browser half. In the kind's rule, each step:

```ts
const water = waterOf(w)
me.data.want = [vx, vy, vz]   // or: seek(me, w, goal, 0.3, water)
move(me, w, dt, water)        // or swim(me, w, dt, water) for a body that never walks
animate(me, w, dt)
```

## Plugins it works with

- **terrain3d**: `terrain3d.swimmer3d.ts` hands `bed` (`rawAt`) and `depth` (`depthAt`).
- **ocean3d**: `ocean3d.swimmer3d.ts` hands `surface`, `floatAt` over the kind's `span`: the sea every
  seat draws, its swell and all.
- **walker**: `walker.swimmer3d.ts` hands `wade`, the row's walker kind's, and `walk`, walker's `walk` on
  the ground walker's mods make.
- **npc3d**: its `swimmer` body moves an NPC by `move` and `seek`, and switches anim's stance between its
  definition's `stances.walk` and `stances.swim`.
- **anim**: draws a swimming row as it draws a walker's, in the stance its `rig` names.
- **math**: deterministic maths, so a predicting page swims the server's body.

## It throws when

- a kind's number is not finite or out of range: `swimmer3d kind <kind>: <field> <value> is not a
  number above 0` (or `at or above 0` for `buoyancy`, `float`, `clearance`, `bank`, `bankMax`, `pitch`,
  `pitchMax`), or `buoyancy` is over `rise`;
- a row's kind (or its `as`) is not in the table: `swimmer3d kinds has no kind <kind>`;
- `waterOf` is asked in a scene that names no bed;
- the scene names one of `wade` and `walk` without the other.

## Tests

- `swimmer3d.sim.test.ts`: easing, rise and sink, buoyancy and floating, the bed's clearance, the surface
  and lying on the bed, the swell's lean, turning, banking, pitching, `seek`, `as`, every throw, two runs
  on the same numbers, and `move` walking a row into the water and out again through a scene's mods.
- `plugins/terrain3d/terrain3d.swimmer3d.test.ts`, `plugins/ocean3d/ocean3d.swimmer3d.test.ts`,
  `plugins/walker/walker.swimmer3d.test.ts`: each mod, on a scene the scenemanager loads.
- `games/wateringhole/plugins/animals/animals.sim.test.ts`: a gator walks into the pond, swims, and
  walks back out.

## Keywords

swimming, swim, swimmer, fish, eel, gator, alligator, crocodile, otter, seal, diver, underwater, float,
buoyancy, surface, swell, waves, amphibious, land and water, wade, shore, pond, lake, sea, kinematic
controller, deterministic, prediction, `swim`, `seek`, `move`, `waterOf`, `world.swimmer3d`
