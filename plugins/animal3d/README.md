# animal3d

The animals the engine ships with: the library's rigged animals of the pro-ng kit (`pro-ng/kit/animals/rigged/`, the
brown bear, the lion, the alligator, the toucan and the rest). One plugin for all of them.

- **`animal3d.sim.ts`**: `animal`, the rule an animal kind of a game hands out as its own (`export const bear =
  animal`): npc3d's NPC each step (it senses, chooses and walks on walker's ground, or swims on npc3d's swimmer body),
  then its body laid along the land (`lie`), by its definition's `tilt` `{ along, across, ease }`.
- **`animal3d.plugin.ts`**: the browser half, listed in `plugins` after anim: lays each row's `pitch` and `roll` on the
  body anim draws, for a kind whose definition gives `lays` `{ pitch, roll }`.
- **`animal3d.npc3d.ts`**: npc3d's mod. `world.npc3d.mods.behaviors` holding `animal3d` gives `bite`, `bolt`, `roam`,
  `perch`; `world.npc3d.mods.bodies` holding `animal3d` gives the bodies `animal` (walker's) and `bird` (flyer3d's in the
  air, walker's on the ground on the clips its definition's `ground` lists). Each goes at the pace of the clip it is told
  to go on, its row of the animal's measured table (metres over the ground over its length, times its rate), as anim
  and motion3d move a body at its clip's speed: no behaviour and no kind gives an animal a speed. `animal_item` and
  `bird_item` are the same bodies on the item3d path: each plays the verb it is told to go on, on the row (`verb`,
  `clipT`), never through anim, at that verb's pace off the item's measured table (its definition's `measure`), and
  animal3d.plugin draws it as its item. They take no route. demo_world3d's lightlab runs on them.

Every animal is its own: its skeleton, its clips and their names, its measure, its walker, flyer3d and anim numbers are
its own config, and nothing of one is taken for another. A new animal is config, never code.

An animal a world3d place's solver placed is spawned by world3d at its den and runs on world3d's own animal behaviours,
`den` and `prowl` (`plugins/world3d/README.md`, Animals). demo_world3d's lightlab has a bear, a dog (the Labrador) and a bird (the crow, the wateringhole toucan's flyer with walking on the ground).

It came from the wateringhole's own `animals` plugin, whole.

## Verbs, never clips

An animal is animated only through its verbs. A verb is a clip as it comes out of the animal's item: the library's
name for it (`scripts/animals/verbs.json`), such as `fly`, `glide`, `take_off` or `land`. A definition, a slot, a row's
`verb`, the measure and every piece of code name verbs and nothing else.

Forbidden:

- naming an item's original clip anywhere: in a definition, a slot, a row, a scene, a test or code;
- reading an animation from the source model, its sidecar's `clips`, or any file but the item's verbs;
- mapping a clip name to a verb, or a verb to a clip name, outside the item's own bake.

## The animal body

`animalBody` (`animal3d.sim.ts`) is animal3d's body for an animal: it walks, paddles at the water's surface, swims under it and flies, its `mode` (`walk`, `paddle`, `swim`, `fly`) changed only by the body, from where it is and what is pressed. A rule sets `go` ([x, z], 0 to stand), `stick` ([right, ahead]), `rise` (−1 to 1) and `press` (a slot's name) on an animal's row and calls `animalBody.step(me, w, dt)`; it turns the animal, moves it at the pace of the verb it plays, stands it on the land (`rawAt`) or the water (`heightAt` less its float), lies it along the slope while it walks and writes the `verb` and `clipT` to play. Walking into water deeper than its `water.wade` it paddles; `rise` below 0 at the surface takes it under, where it swims (W forward, A and D turn, `rise` down and up) until it is back at the surface; a press of its `fly` slot takes off on its `takeoff` verbs, and flying it goes forward at its fly verb's pace, A and D turning it, S flapping it up and W coasting it down to its `air.floor` over the land or the water and no lower; let go it coasts on its `glide` verb (its fly verb where it has none), sinking by `air.lift` less `air.gravity`, and flaps back up once `air.sag` under the height it reached. It lands only on a press of `fly` within `air.reach` of what is under it, on its `land` verbs. `takeoff` and `land` are a verb or a list played in turn. Swimming and flying move through kinematics3d on the words `air` and `water` that `animal3d.kinematics3d.ts` delivers (`world.kinematics3d.mods.behaviors: ["animal3d"]`), which hold the body up so it never falls. The row's `as` names the animal, as walker's does. `controlled` is a seat's rule over it (`player: controlled`): stick, look, zoom, `slot(name)`, `rise(v)` and `animal(dir)`.

Slots are the vocabulary, `world.animal3d.slots`: each name with a shape, `move`, `stand`, `paddle`, `float`, `swim`, `fly`, `once` (an attack) or `state` (a sleep: `in`, `hold`, `out`). An animal's definition fills each slot it has with one of its own verbs (`rat`: `sleep: { in: "idle_to_lie", hold: "lie", out: "lie_to_idle" }`); a slot it leaves out does nothing, and a mode whose slot it leaves out is never entered. The body trusts the definition to name only verbs the animal has. Its `water` { wade, float, climb } and `air` { climb, gravity, lift, flap, sag, floor, reach, launch } are its numbers in the water and the air. The animal's item3d item is drawn posed at the row's verb by `animal3d.plugin.ts`; its `measure` file (`<animal>.verbs.json`, every verb measured by the game's bake) gives each verb's length and travel. Needs item3d listed before animal3d and render3d after.
