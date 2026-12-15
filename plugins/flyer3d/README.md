# flyer3d

A kinematic body that flies, a walker for the sky: it holds a height over the ground, climbs and
dives at set rates, turns and banks into its turns, pitches its nose with its climb, takes off and
settles back onto the ground, and seeks a point in the air or a perch on the ground, the same on the
server and a predicting page.

## Why use it

Use flyer3d for anything that flies by flapping or hovering rather than by an airframe: birds of
every size (a toucan, an eagle, a gull, a hummingbird), bats, bees and other insects, a dragon, a
drone. Every number a game tunes is in one table per kind (how fast it eases to the speed it asks,
how fast it turns, climbs and dives, the lowest and highest it flies over the ground, how far it
banks and pitches, how low it lands), and it holds its clearance over the ground the game draws, so
a bird skims a hill and a pond without passing into either. For a fixed-wing plane flown by forces,
use flight3d.

## How it works

flyer3d has a server half only, and no row: the air a truth flies in is made the first time a rule
asks for it. `world.flyer3d.kinds` is the table of kinds whose rows fly; each entry is `radius`,
`accel`, `turnRate`, `turnMax`, `climb`, `dive`, `clearance`, `ceiling`, `bank`, `bankMax`, `pitch`,
`pitchMax`, `lean`, `perch` and `seekSpeed`. A row flies as the kind its `as` names when it names
one. `check` throws naming the kind and the field of a number out of range.

A flying row carries `pos`, `yaw`, `vel` (y up), `grounded` (perched), `speed`, `pitch` and `roll`
(for its look to lay on the body); its rule sets the intents `want` [x, y, z] (the velocity asked
for) and `face` (a yaw to turn to, or null).

The air is handed in: `{ height(x, z) }`, the ground a body flies over and lands on, the water's
surface where there is water. `airOf(w)` makes it from the scene's mods,
`world.flyer3d.mods: { height }`, once per truth.

- `fly(me, w, dt, air)`: a perched body stays on the ground until asked up or across, then takes
  off. Flying, `vel` eases toward `want` (up held within `dive` and `climb`), `yaw` turns toward
  `face` or the way it asks to go, and the body moves. Under `clearance` over the ground it is lifted
  at `climb`, never snapped, and rests on the clearance without overshooting it; over `ceiling` it is
  lowered at `dive`; between them it holds the height it flies at, so it glides out over a cliff
  rather than dropping with the ground. Asked down and not across, it is not held by the clearance,
  and at or under `perch` it settles on the ground. `roll` eases toward `bank` times its turn rate,
  `pitch` toward `pitch` times its climb, both held by their limits.
- `seek(me, w, goal, arrive, air)`: flies straight at a point in the air at `seekSpeed`, slowing
  inside 4·seekSpeed/accel metres at the gain that closes on the goal without passing it, so it
  never circles it, and hands back true within `arrive`. A goal under the clearance is a perch: it
  flies over it, comes down slowing and settles, and is there once it stands within `arrive` of it.
- `numbers(me, w)` and `kindOf(me)`.

## Using it

```json
"world": {
  "loader": { "assets": { "land": { "type": "json", "url": "assets/land.json", "preload": true } } },
  "terrain3d": { "field": "land" },
  "flyer3d": {
    "kinds": {
      "toucan": {
        "radius": 0.3, "accel": 3, "turnRate": 6, "turnMax": 4, "climb": 3, "dive": 6,
        "clearance": 2, "ceiling": 40, "bank": 0.15, "bankMax": 0.9, "pitch": 0.1, "pitchMax": 0.6,
        "lean": 8, "perch": 0.3, "seekSpeed": 8
      }
    },
    "mods": { "height": "terrain3d" }
  }
}
```

flyer3d is not named in `plugins`: it has no browser half. In the kind's rule, each step:

```ts
const air = airOf(w)
me.data.want = [vx, vy, vz]   // or: seek(me, w, goal, 0.3, air)
fly(me, w, dt, air)
animate(me, w, dt)
```

## Plugins it works with

- **terrain3d**: the mod `terrain3d.flyer3d.ts` (`world.flyer3d.mods: { height: 'terrain3d' }`)
  hands the land's height, the water's surface where the field floods, so a bird flies over a pond
  at its surface and lands on it, never on the bed. With no `height` named, `airOf` throws.
- **anim**: draws a flying row as it draws a walker's, off the `pos`, `yaw`, `vel` and `grounded` its
  kind's `reads` names; `grounded` false plays its airborne clips.
- **npc3d**: its `flyer` body flies an NPC by `fly` and `seek`.
- **math**: deterministic maths, so a predicting page flies the server's body.

## It throws when

- a kind's number is not finite or out of range: `flyer3d kind <kind>: <field> <value> is not a
  number above 0` (or `at or above 0` for `clearance`, `bank`, `bankMax`, `pitch`, `pitchMax`);
- `ceiling` is not above `clearance`: `flyer3d kind <kind>: ceiling <c> is not above clearance <c>`;
- a row's kind (or its `as`) is not in the table: `flyer3d kinds has no kind <kind>`;
- `airOf` is asked in a scene that names no height: `flyer3d is asked for the air its mods make, and
  the scene names no world.flyer3d.mods.height`.

## Tests

- `flyer3d.sim.test.ts`: easing toward `want`, the climb and dive limits, the lift over rising
  ground and off a cliff, the ceiling, the turn rate and `turnMax`, banking and pitching, takeoff,
  settling, `seek` to a point, to a perch and past the ceiling, `as`, every throw, and two runs
  landing on the same numbers.
- `plugins/terrain3d/terrain3d.flyer3d.test.ts`: a bird over terrain3d's hills holds its clearance
  over the land, and over a flooded sea over the water's surface, not the bed.

## Keywords

flying, flight, flyer, bird, birds, bird game, toucan, eagle, hawk, gull, parrot, hummingbird, bat,
bee, insect, dragon, drone, hover, glide, soar, swoop, dive, climb, bank, roll, pitch, altitude,
clearance, terrain following, ceiling, takeoff, take off, land, landing, perch, roost, seek, fly to,
kinematic controller, deterministic, prediction, `fly`, `seek`, `airOf`, `world.flyer3d`
