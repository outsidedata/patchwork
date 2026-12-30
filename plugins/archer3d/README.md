# archer3d

A body that draws a bow and shoots it: the draw held, the bow bending, the arrow on its string, let go, flying, falling
and standing where it hit. It is guns3d's counterpart for bows, and much smaller: motion3d plays the body, volley3d flies
the arrow, item3d draws the bow, and archer3d joins them.

## Why use it

Use archer3d for a bow, a crossbow, or anything drawn, held and loosed. A bow is an entry in one data file, so another
bow, with other draws, speeds and damage, is another entry and no code.

## How it works

**The archery file**, `{ bows: { <name>: bow } }`, a `json` entry of the catalogue. A bow gives its `item`; its `grip`
and its `string` on that item; the `motions` and `keys` of the body's motion3d file that play it; the motions that make
the body `drops` its draw; its `draws`, each `{ t, flight, damage }`, how long drawn, which volley3d pattern and how much
harm; the `nock` an arrow leaves from; its `range`; its `arrow`; and its `bend`, the item's own clip. The header of
`archer3d.sim.ts` says every field. One that is unknown, missing or names something that is not there throws, naming the
bow and the field.

**Server half (`archer3d.sim.ts`).** A row is an archer while it carries `bow: { name }`. archer3d keeps on it the state
of the shot (`away`, `equip`, `ready`, `draw`, `drawn`, `loose`, `disarm`), the seconds in it, whether the draw is held,
and how many arrows it has let go. The state is whichever motion its upper half is playing, so the picture and the rule
never part.

- `pull(me, held)`: the draw held or let go.
- `drop(me, w)`: the draw let go of with nothing shot.
- `stow(me, w)`: the bow put away, or taken out.
- `run(me, w, dt)`: one step, after the body has been played. Let go before the bow is drawn, nothing leaves. Let go
  drawn, one arrow leaves by the last of `draws` reached, toward what the player looks at.

**Browser half (`archer3d.plugin.ts`).** Bends the bow, moves its string, and draws every arrow: on the string, in the
air, and standing where it hit for `arrow.stand` seconds. `arrows()` is the arrows it draws now.

**The reticle (`archer3d.ui.ts`).** The ui word `draw`, `{ colour, width, length, open, shut }`: four ticks that close as
the bow goes through its draws.

## Using it

1. Put the bow in the items sheet and bake it. Give the archery file its entry.
2. In the body's motion3d file give an activity the motions `equip`, `ready`, `draw`, `drawn`, `loose` and `disarm`, over
   `Spine`, each with a carry whose `prop` is the bow's item and whose `point` is `grip`. The carry of `drawn` may have a
   limb reach `hand`, the point on the string where the drawing hand's wrist goes.
   - `drawn` is a loop: motion3d turns the body to the aim only while a loop plays.
   - While the bow is drawn the legs stand and walk in the aiming clips. Their hips are turned, and over plain idle legs
     the arms point off to one side.
   - The kind's `props` entry hangs the bow where its carry holds it. A carry is eased in from there, so a bow hung
     anywhere else swings in the hand at every new motion.
   - The kind's `blend` is `cross`. Under `inertial`, arms and legs that change clip in the same step throw the arms.
3. In the scene:

   ```json
   "archer3d": { "sheet": "archery", "mods": { "body": "motion3d", "carried": "motion3d", "eye": "chasecamera3d", "loose": "volley3d", "rounds": "volley3d" } },
   "motion3d": { "mods": { "props": "archer3d" } },
   "ui": { "mods": { "behaviors": ["archer3d"] } }
   ```

   List `item3d`, `volley3d`, `archer3d`, `motion3d`, then `particle3d`, `render3d` and `ui`.
4. In the archer's rule call `drive`, then `run`; in its acts, `pull` and `stow`.

## Plugins it works with

- **motion3d**: plays the body (`motion3d.archer3d.ts`), and takes the bow from archer3d as its prop
  (`archer3d.motion3d.ts`).
- **volley3d**: flies the arrows (`volley3d.archer3d.ts`). A draw's `flight` is one of its patterns.
- **hitscan3d**: what an arrow meets, through volley3d.
- **chasecamera3d**: the line the player looks along (`chasecamera3d.archer3d.ts`).
- **item3d**: the bow, and the clip that bends it.
- **ui**: the reticle.

## Where to try it

`games/demo_archer3d`: a compound bow, the Pro Longbow Pack's clips, and bales at 10, 25 and 50 m.

## Keywords

bow, archer, archery, arrow, longbow, compound bow, crossbow, draw, nock, loose, release, full draw, draw strength,
string, quiver, reticle, stuck arrow, `pull`, `stow`, `run`, `world.archer3d`
