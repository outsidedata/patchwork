# world3d

## What a scene gives

A scene names world3d in `plugins` and its place in `world.world3d.place`, and that is all of world3d it needs:

```json
"world": { "world3d": { "place": "tavern" } },
"plugins": ["loader", "scenemanager", "player", "world3d"]
```

Before the scene boots, scenemanager hands it to world3d's scene mod (`world3d.scenemanager.ts`), with no line of
the scene asking (`addons/scenemanager/scenemanager.json`). The mod reads the place's world file, which the bake
wrote, and lays under the scene the blocks of `world3d.scene.json`: `always`, and each block the world file's
`holds` names (`people`, `animals`, `bugs`, `things`, `spaces`, `hair`, `decals`, `lights3d`, `physics`, `terrain3d`, `ocean3d`, `lod3d`), the ones the place has. Each block gives
plugins, each before or after another, `world` lines, prefabs, actors and the kinds of the sim. The world file's
`sky` and `time` give the sky. The bake writes `holds` from what the place has, so a place that gains people gets
the people block the next time it is baked.

A block is laid under the scene. A value the scene gives itself stands, and an object is merged key by key. A list
under `mods` is joined, the scene's first. A kind the scene's sim has stands over the one world3d hands it.
`world.world3d.off` names blocks and plugins the scene does without: `"off": ["shadow3d", "things"]` leaves out
shadow3d with its `world.shadow3d`, and the usable things.

What is wrong is never changed into something else. It goes on the warnings stack (`addons/warnings`), and that one
thing is not done: a place the catalogue has no world file of (the scene is handed back as it was, and nothing of
the place is drawn), a world file baked before `holds`, a retired line (`lighting`, `rooms`, `sunbeam`, `areas`,
`baked`, `playerStart`), a kind the sim has not got, a clip or joint the place has not. The stack is
`window.__warnings` on a page and `globalThis.__warnings` on node, each `{ from, what, fix, at }`, each also written
once to the console.

## The solver and the game

A place's people come from two sides, and each side knows only its own half.

**The solver** (the library's stronghold) places points. For each person it writes their word (`old_woman`,
`smith`) and their chains of landmarks. For each verb it writes the verb's id (`walk`, `worship`) and its type:
`loiter`, done standing at a landmark, or `transfer`, done walking between landmarks. Its activities name verbs by
id, and its landmarks are positions and the way each one faces. The solver names no FBX file, no clip and no
character model. Its list of verbs and people is `stronghold/src/lib/util/people.mjs`, which holds ids and types
and nothing else.

**The game** decides what each person looks like and what each verb plays. In demo_mmo3d its bake
(`assets/demo_mmo3d.bake.ts`) does this after pro-ng writes the crowd file:

- each verb gets its clips, and each person their body, from the game's own table, `assets/hills/hills.verbs.json`,
  by the names `player.rig.json` gives them:

  ```json
  { "verbs": { "walk": ["walk"], "limp": ["injuredWalk"], "worship": ["praying", "praying2", "praying3", "praying4", "praying5"] },
    "people": { "old_woman": "old_woman" } }
  ```

The bake stops with an error when the solver sends a verb the table has no clips for, a clip the rig has not got, or
a person the rig has no body for. A new verb or person in the solver means a new line in the game's table or a new
body in its rig. A place with no people needs no table: its verbs are not checked.

world3d reads the crowd file once the bake has filled it in: `verbs` as `{ id, type, clips }`, and `people` as
`{ person, model, chains, activities? }`, `model` the body the game draws them by.

A scene can cap how many people of a word are spawned with `world.world3d.caps`, `{ <person>: <most> }`, e.g.
`{ "stripper": 4 }`: the first `<most>` of that word in the crowd file are spawned. A word it does not name, or no
`caps`, is not capped.

### Animals and bugs

Animals and bugs come from the same two sides, each its own list beside the people's and never in it.

**Animals.** The solver writes each animal's word (`bear`) and its chains of **dens**: a den is a place whose data is
`{ den, degrees, activities }`, as a landmark is `{ landmark, degrees, activities }`. Its activities are the solver's
`animalActivities`, and their verbs are the animals' own registry, `stronghold/src/lib/util/animals.mjs` (`prowl`,
`sniff`, `rest`), never `people.mjs`'s. pro-ng writes them as `<place>.animals.json`, `{ verbs, activities, dens,
animals }`. The game's animals table gives each animal its body and its own clips for each verb, apart from its
people's table, since every animal is its own (no two share a skeleton or a clip's name): demo_world3d's
`assets/demo_world3d.animals.json`, named by its bake's `GAME.animals`:

```json
{ "animals": {
    "bear": { "body": "brown_bear", "verbs": { "prowl": ["Walk"], "sniff": ["Idle_1", "Idle_2"], "rest": ["Lying_Breathing_01"] } },
    "dog": { "body": "labrador", "verbs": { "prowl": ["walk_fwd_01"], "sniff": ["idle_sniff_01"] } } } }
```

`world.world3d.animals` is `{ <animal>: <kind> }`. world3d spawns each animal at the first den of its first chain over
its kind, and it runs on npc3d with world3d's animal behaviours, `den` and `prowl`, which read the animals file alone,
and play the animal's own clips. An animal has no crowd3d and no people's verb: it is animal3d's (`plugins/animal3d`),
on animal3d's `animal` or `bird` body, which goes at the pace of the clip it is on, drawn by anim.

**Bugs.** The solver writes each bug's word (`butterfly`, `fly`, the library's `bugs.mjs`) and its **home**, a place
whose data is `{ home }`. A bug lists no verbs, no activities and no chains. pro-ng writes `<place>.bugs.json`, `{ homes,
bugs }`. The game's bugs table gives each bug the bugs of its bug sheet it may be (`assets/demo_world3d.bugs.json`,
`GAME.bugs`), and world3d spawns each at its home over `world.world3d.bugs`, one of them at random. Then it is bugs3d's:
nothing controls it.

The bake stops naming an animal the table has not got, a verb an animal does with no clips of its own or a bug with no sheet bugs. The two files are
written for every place and catalogued, with their scene lines, only where the place holds some. demo_world3d's
lightlab has a bear in its crowded room, a dog and a bird on the open ground before its rooms, butterflies on the open ground before its rooms and flies in its hearth room.

## The world

The place's root solver places one nav place named `w3d_world` (`world(at, settings)`, the library's
`stronghold/src/lib/util/world.mjs`), its data the world's settings from the solver's `rules.mjs`, the way
`w3d_lighting` carries a room's look. Each top-level key is one thing, so a game's overrides file changes any one of
them by `w3d_world.<key>` (daytime in place of night: `w3d_world.time`). The library's `build-visibility-tree.mjs`
writes it as `<place>.world.json`, and stops, naming the key, when one it needs is not given. world3d reads it on its
first tick and holds it (`settings()`; `World`, `world3d.sim.ts`).

```json
{
  "outdoor":  { "exposure": 1, "ambient": { "color": "#000000", "intensity": 0 }, "sky": 1, "fog": {...}, "grade": {...} },
  "indoor":   { "exposure": 1, "ambient": { "color": "#3a3328", "intensity": 0.15 }, "sky": 0, "fog": {...}, "grade": {...} },
  "rooms":    { "distance": 100, "hops": 1 },
  "lamps":    { "distance": 100, "hops": 1, "casters": 99 },
  "areas":    { "reach": 1000 },
  "sunbeam":  { "reach": 20 },
  "sky":      { "plugin": "skydome3d", "settings": { "day": 1200, "look": {...}, "shadow": {...} } },
  "time":     { "t": 600, "rate": 0, "doy": 138, "lat": 45, "phase": 0.538 },
  "lights3d": { "grid": [16, 9], "slices": 24, "shadows": {...} },
  "lightmap": { "texels": 20, "padding": 2, "facing": 0.05, "bias": 0.002, "lamp": { "radius": 0.05, "rays": 32 }, "ao": { "rays": 32, "reach": 0.5 }, "kept": 4 }
}
```

`lights3d` and `lightmap` may be left out: no lights3d, no light maps. Every other key is needed.

### The looks

A look is the same set of values wherever it comes from:

- `exposure`: the frame's exposure is multiplied by this.
- `ambient`: the colour and strength of world3d's own ambient light.
- `sky`: the share of the sky's and sun's light that gets in.
- `fog`: the fog's colour and density. A colour of `sky` is the sky's own at its horizon, whatever the time and the weather.
- `grade`: a tint over the picture, its saturation and its contrast.

A solver gives a room its own look through `lighting(where, at, look)` (`stronghold/src/lib/util/lighting.mjs`), an
`indoor` place named `w3d_lighting` that becomes the `look` of the room it stands in. What is laid each frame:

- **Camera in a room:** that room's look, else the world's `indoor`.
- **Camera in no room:** the world's `outdoor`.

### The three cullings

Rooms, lamps and areas are culled apart, each by its own numbers, so a game can make any one more aggressive.

- **Rooms** (`rooms`): of the place's kit, the rooms `hops` steps or fewer over `connected` from the camera's room are
  drawn (0 the room alone, 1 it and the rooms it is connected to, and so on; the outdoors is one step past a room that
  is `outside`), and none whose box stands further than `distance` metres. Outdoors, all of it, in `distance`.
- **Lamps** (`lamps`): each spawn of the place's effects belongs to the room its point stands in, or to the outdoors.
  In a room, the lamps of every room `lamps.hops` steps or fewer from it shine, and the outdoors' where those steps
  reach it. In no room, only the outdoors' lamps, so no room's lamp shines from outside. Never a lamp of a room past
  `lamps.distance`, nor an outdoor one further. Of each room's spawns with a lamp that casts a shadow, and the
  outdoors', only the brightest `lamps.casters` cast (intensity × distance, the first placed on a tie), chosen once as
  they are placed.
- **Areas** (`areas`), below.

`culled().lamps` counts the spawns shining, not, and casting; `culled().lightmaps` names the rooms drawn by their
light maps.

`lamps()` is every lamp of the place: each spawn whose effect has a lamp layer, by its effect's name and its index in
the effects file's `spawns`, with its live particle3d effect. Writing that effect's `drivers` drives that lamp alone, so
a game changes one lamp's tint, brightness or reach at runtime.

### The sky's light let in

The sky's own key light, the sun or the moon (the sky plugin's mod, `skydome3d.world3d.ts`), let in through the
windows and outside doors of the room the camera stands in, drawn by shadow3d's `room` part (`world3d.shadow3d.ts`,
`room`). While the camera is in a room with `outside`, world3d's `letIn` hands shadow3d that room's shape,
`sunbeam.reach` and the key light's colour; shadow3d fits a box of its map to the room and `reach` metres back toward
the sky, and lights the room alone by it. world3d's `still()`, up when the place is built, each time what it draws
changes and when a door comes to rest, is its `still` mod for shadow3d, which draws its far part again on it. world3d gives every scene shadow3d
(What a scene gives), unless its `off` names it.

### On the dev page

world3d's panel tunes the world world3d holds, with no rebake, gone on a reload or a rebake: `rooms` and `lamps`
(`distance`, `hops`), the areas' `reach`, and an `indoor look` and `outdoor look` folder. `useGlobalSettings`, a debug
checkbox held by world3d itself, lays the world's `indoor` look in every room, passing over the rooms' own.

## Areas

A second culling of the place, coarse where the rooms' is fine, and apart from it. Every solver the run placed is an
area (a pro-ng `group`, as stronghold's compiler writes each branch), and so is the place's top, area 0: a tree, as the
solvers were. pro-ng's cut writes `<place>.areas.json`, each area's name, parent, children, `last` (the greatest number
under it) and its box round everything in it and under it, and gives every vertex of every mesh (the solids, the
coverings, the timber and the kit) the number of its area, `_AREA`. The bake names it in the catalogue as
`<place>.areas`.

Each frame world3d searches the tree from area 0. An area whose box stands further than the reach from the camera is
dropped, and everything under it with it, none of it looked at; an area in reach has each of its children looked at the
same way. A dropped area draws nothing: no wall, roof, timber or kit, no effect (its spawns are stopped, and emitted
again when it comes back) and no hair. What the rooms draw is decided as before; the areas only take away.

The reach is the world's `areas.reach`, metres. world3d's panel holds it as a slider running across the whole place, and the god view boxes each area kept
in blue and each dropped in red. `culled().areas` is `{ tested, kept, dropped }`.

## A place in pieces

A place too big for one glb is baked in pieces: its root solver places the hint `w3d_pieces`
(`pieces(at)`, the library's `stronghold/src/lib/util/pieces.mjs`), one line in its walk beside its `w3d_world`. The cut
then writes one glb for each solver the root placed, with everything under it, and one for what the root placed itself,
`<place>.<n>.glb`, `n` its area's number, in place of `<place>.glb`. Each of those areas says `piece: true` in
`<place>.areas.json`, and the bake names each glb in the catalogue, `<place>.glb.<n>`. A `w3d_pieces` in a solver under the
root does nothing. Every other file is the whole place's, one each. The light lab is baked so, nine glbs, a room each.

world3d loads every piece and draws each as a mesh of its own, at most three draw calls a piece, with the one set of
materials and the one skeleton. Nothing else changes: the rooms, lamps and areas are culled by the same rules, worked out
once for the place, and each piece's index holds what of it is drawn. `culled()` is all of them added up.

## Physics

A place has physics when its root solver places the hint `w3d_physics` (`physics(at, settings)`, the library's
`stronghold/src/lib/util/physics.mjs`), one line in its walk beside its `w3d_world`, its settings from the solver's
`rules.mjs`: `box3d`, which is `world.box3d`'s, and `plane`, how `thick` the place's planes are. A `w3d_physics` in a solver
under the root does nothing.

The bake reads it from the place's nav file, adds `physics` to the world file's `holds`, writes the settings there as
`box3d`, and gives the planes of the place's shapes file their `look`. The `physics` block of `world3d.scene.json` gives the
scene box3d and box3dvehicle: the place is solid by shapes3d's `fixed` mod and the land by terrain3d's `ground`, the chunks
within `chunk.around` of each body. A game's cars are its own, `world.box3dvehicle.vehicles`. The light lab has physics.

## Trees, rocks and shrubs

A solver says what lod3d scatters round its place in one file of its folder, `<solver>.lod3d.json`, beside its
`<solver>.terrain3d.json` where it has one. A solver without the file has no lod3d of its own. It holds `world.lod3d`'s
own fields (`rings`, `layers`, `budget`, `hollows`, `widest`, `remember`: `plugins/lod3d/README.md`), and `items`, the
kit item each row of its `item` layers is, as an items sheet gives it:

```json
{ "rings": [250, 800, 2400], "budget": 2, "hollows": 16,
  "items": { "pinyon": { "kind": "nature/moab/plants/pinyon", "lod": true } },
  "layers": { "trees": { "on": ["land"], "rows": { "pinyon": {} }, "cell": 40, "spacing": 16, "seed": 71, "density": 0.35,
                         "size": [0.8, 0.6], "item": { "shells": 2, "card": 0 } } } }
```

The bake copies it as `<place>.lod3d.json`, builds its items into `lod3d/` beside it with their materials in the place's
looks file, copies there each model a layer's `mesh.asset` names (`<asset>.glb` beside the solver's file), catalogues them
all and adds `lod3d` to the world file's `holds`. An item with `"lod": true` is photographed for its card, so the
library's kit runtime (`yarn pro-ng:runtime`) must be running. The game lists none of it by hand.

As the scene loads, the mod lays the file under `world.lod3d` and its items under `world.item3d.items`, and lists lod3d,
item3d and instances3d. A value the scene gives itself stands: `"lod3d": { "layers": { "trees": { "density": 0.1 } } }`
changes that one number. `"off": ["lod3d"]` leaves it all out. The layers stand on terrain3d's land, the solver's or the
game's. Only the solver the place is baked from is read, not one it placed. The light lab has such a file.

## Light maps

A place whose world gives `lightmap` has each room lit once, at `yarn bake`, by the lamps standing in that room, into a
light map of its own. The bake (`world3d.lightbake.ts`) gives each triangle to the room it looks into (its middle moved
`facing` along its normal, then `roomAt`); a triangle in no room, the outside of the house, is not baked and is lit by
the sky. Each room's triangles are unwrapped by xatlas into one light map. In a headless Chrome on the GPU
(`world3d.lightbake.page.ts`) it traces rays through a BVH of every triangle (`world3d.bvh.ts`): each of the room's
lamps' light as three lights it, with a soft shadow, and ambient occlusion with a reach. A room's lamps are every lamp
of every effect placed in it, those inside the effects an effect is made of among them, each with the `near` it has on
the page (particle3d's `NEAR` where it gives none) and at the middle of its flicker. An effect with a lamp the bake does
not light (a spot, or a number that is a driver) is named in a warning and none of its lamps is baked: the page lights
them live. It writes, each file but the index compressed with zstd:
- `<place>.lightmap.json`, the index (version 3), with `width` and `height`, the largest room's picture;
- `<place>.lightmap.bin`, the meshes' split, its picture coordinates in 16 bits;
- `<place>.lightmap.<n>.bin`, room n's picture: `width` × `height` texels, four half floats each, its light in rgb (up
  to 65,504) and its ambient occlusion in a, the room's own texels in its corner, for every room with triangles (a room
  with no lamps has no light in it).

The first two are named in the catalogue as `<place>.lightmap` and `<place>.lightmapbin`. The page unpacks each file in
a worker (`world3d.lightmap.worker.ts`). An index of any version but 3 stops the page: bake the place again.

The light is light alone, no material in it: a pixel multiplies it by its own colour. On the page
(`world3d.lightmap.ts`), each lamp of a room with a light map carries that light map's number (particle3d's
`lightmap`), and lights3d leaves the lamp's light off the surfaces its light map draws. Every room world3d draws (the
camera's room and those `rooms.hops` steps out, or outdoors every room, none past `rooms.distance`) is drawn by its
light map: the page holds `kept` rooms' pictures at once, each a layer of one texture, the camera's room first (outdoors,
the rooms nearest the camera), and lets go of the room longest undrawn when another needs its place, never one drawn
this frame. A room's picture is fetched once, when it is given a
place, and until it lands the room is lit by its lamps. People and everything that moves are lit by the room's lamps
all along, and what they stop of a casting lamp's light is taken off its light map (lights3d's `lights3dStopped`), so
a person's shadow falls on a baked wall. The maps hold direct light alone, nothing bounced; the doors stand in them as
the bake found them, shut or open; and a baked lamp's flicker shows on what moves, not on the walls. A light map the index lists that is not there stops the page, naming it. Changing a lamp means baking again.

| `lightmap` | |
|---|---|
| `texels` | a light map's texels a metre |
| `meshes` | `{ <mesh>: { texels } }`: a mesh's own texels a metre (`{}` names none), so small things can take fewer |
| `padding` | texels between charts, and dilated |
| `charts` | `{ maxCost }`: xatlas's limit on growing a chart; higher makes fewer, larger charts |
| `pack` | `{ bruteForce }`: xatlas tries every place for each chart, packing tighter and slower |
| `zstd` | the level every file is compressed at |
| `facing` | metres a triangle's middle is moved along its normal to find its room |
| `bias` | metres a ray starts off its surface |
| `lamp` | `{ radius, rays }`: the ball a lamp's shadow rays aim at, and how many a texel |
| `ao` | `{ rays, reach }` |
| `kept` | the rooms whose pictures the page holds on the GPU at once, a whole number of 1 or more |

## Interactions

A kit thing can say it is used: a door, a lever, a secret bookcase. Pressing E before it moves it to its next state,
and its walk shape goes with it, so an open door lets you through and a shut one stops you. Nothing about any one kind
is in world3d.

- **In the kit.** A kind's `<kind>.interactions.json` gives its states, the clip that brings each in, the word a player
  is shown (`Open`, `Shut`), the state each goes to when used and how far off it can be used. Its `.py` appends the
  point it is used from, and its `_clips` bones move it, skinned into the place's glb (its piece's, in a place in pieces): no draw call is added
  (pro-ng's KIT.md, "Interactions").
- **In the bake.** pro-ng writes `<place>.interactions.json`, every usable thing with its bones' pivots and moves, and
  ties each walk shape a bone carries to that bone (`bone` in the shapes file). `interactions` is a part of `PARTS`, so
  every game's bake copies and catalogues it with no change of its own. The solver is not touched.
- **On the server.** The `world3d` row holds each thing's `{ state, t }`. `interact(w, by)` uses the thing `by` faces
  within reach; a thing used mid-swing turns back from where it stands. shapes3d's `carry` mod, delivered by world3d,
  turns each carried walk shape by the same pose, a bone turning about a level axis (a boom lifting) included.
- **Links.** A solver that placed two usable things can make one the other's trigger: a place of its walk whose data
  names the `world3d_trigger` and the `world3d_target` (the library's stronghold NAV.md, "Links"), which reaches the place's nav file
  by their whole names. `interact` on the trigger uses each of its targets with it, each from where it stands, and a
  target is never offered, on the server or in the ui. demo_world3d's lightlab has one: its lever room's lever opens
  and shuts both its doors.
- **Doors on the walk.** Where a solver cuts a door and names the door item standing in it, its door-cutting code
  writes `world3d_door`, the door's whole name, in the data of the door's two walk places, `outside the <door>` and
  `inside the <door>`, the only way the walk crosses that doorway. nav3d hands it on the step (`nav3d.npc3d.ts`), and an
  NPC about to walk from one of the door's places to the other asks world3d's `door` mod (`world.npc3d.mods.door:
  'world3d'`, `world3d.npc3d.ts`): `opening` in `world3d.sim.ts` uses the door where it is not opening, and hands back
  the seconds until it stands open, open being the state its start state goes to. A link's target door is used on its
  own; its trigger and the trigger's other targets are left as they are. A door the interactions file has not throws.
- **On the page.** world3d holds each thing's clip at the row's `t`, and its ui mod shows `E Open` over the thing the
  seat's body faces: the row its `player` row holds, or the `player` row itself where it holds none (mech's player
  holds a contractor or a mech; its USE hands that body to `interact`).

The scene's side, as lightlab has it:

```json
"shapes3d": { "mods": { "shapes": ["world3d"], "carry": ["world3d"] } },
"ui": { "panels": { "interaction": { "anchor": "top-left", "interaction": { "style": "interaction", "key": "E" } } },
        "styles": { "interaction": { ... } }, "mods": { "behaviors": ["world3d"] } }
```

with `ui` in `plugins` after `world3d`, and the player's act calling `interact(w, body)` on its use key, `body` the row
the prompt offers by.

A carried walk shape turns only about up. box3d's statics and nav3d's ways do not follow a thing that moves.

## Spaces

A kit thing can offer a body motion3d's activities where it stands: a ledge, a chair, a cold room. Nothing about any
one kind is in world3d.

- **In the kit.** A kind's `<kind>.spaces.json` gives its space, a shapes3d kind's own keys (`shape`, `activities`,
  `priority`, `data`, `points`) in its own frame, and its `.py` appends it as it builds (pro-ng's KIT.md, "Spaces").
- **In the bake.** pro-ng writes `<place>.spaces.json`, every thing that offers one with where its zero stands.
  `spaces` is a part of `PARTS`, so every game's bake copies and catalogues it with no change of its own, and a place
  with a space holds `spaces`.
- **In the scene.** `world3d.scene.json`'s `spaces` block names world3d's mod for motion3d, `world.motion3d.mods:
  { spaces: ['world3d'], faces: ['world3d'] }` (`world3d.motion3d.ts`), joined after the scene's own: `spaces` is
  each thing's space, worked out as shapes3d works out a row's of the same kind standing there, its id
  `world3d:<whole name>`; `faces` is the upright sides of the place's walk boxes, as shapes3d hands a solid box
  row's, so a body vaults and climbs them. A scene whose own rows offer spaces too names shapes3d beside it,
  `spaces: ['shapes3d']`.

demo_motion3d's `solved` is main's yard baked so, every station where main stands it, offering motion3d what main
offers at every one (`demo_motion3d.sim.test.ts`).

## Pictures

A kit thing can hang a picture: a poster on a wall (the library's `modern/pictures/decal`), a photo in a frame. The kit
item names it by a word (`Picture: "foo"`); the library holds no picture. The game owns the pictures and maps each word
to one of its files in its decals table, `assets/<game>.decals.json` (`{ "foo": "decals/foo.png" }`), which its bake's
`game` names as `decals`, beside `verbs` and `rig`. The bake writes the place's `pictures` part (decal3d's marks) and
`decals` part (decal3d's looks), names each word's file `picture-<word>` in the catalogue, and stops on a word the
table does not map. A place that hangs any holds `decals`, which gives its scene decal3d pressing them onto the walls
through world3d's `sources` mod (`world3d.decal3d.ts`). demo_world3d's sun room hangs two, `foo` and `bar`.

## Lighting overrides

A graphics card has a fixed number of texture units, and a place lit by everything (the sky's shadow and environment,
lights3d's lamps and shadow atlases, the light maps, the hero shadow) can ask one shader for more than a card has.
Lighting overrides cut the scene's lighting down by a named preset before anything is booted, so nothing past the cut
is ever made or reaches the GPU, and the same name cuts the same way in every game. No lighting plugin knows about it:
the preset is laid into the settings each plugin already reads.

The scene names the preset, and its game's manager scene names world3d's scenemanager mod, which does it between the
scene being read and its boot:

```json
"world": {
  "scenemanager": { "mods": { "scene": "world3d" } },
  "world3d": { "lightingOverrides": "no-shadows" }
}
```

`lightingOverrides` is a preset's name, or `{ "preset": "<name>", ...keys }` with keys of its own over the preset's.
The presets ship with world3d as data, `world3d.lighting.json`; a game ships its own as
`world.world3d.lightingPresets: { <name>: <preset> }`, a name of its own over world3d's. A preset holds only what it
changes, and whatever it leaves out stays as the scene has it:

| Key | What it does |
|---|---|
| `about` | a line for a person; never read |
| `plugins` | `{ <plugin>: false }`: the plugin out of `plugins`, and its `world.<plugin>` with it |
| `world` | laid over the scene's `world`: an object into an object, `null` deletes the key, anything else replaces it |
| `prefabs` | the same, over the scene's `prefabs` |
| `place` | the same, over the place's world file (The world, above): `lamps`, `lightmap` and the rest |

world3d's own presets:

| Preset | What it turns off |
|---|---|
| `full` | nothing |
| `no-lamp-shadows` | lights3d's shadow atlas; no lamp casts |
| `no-sky-shadow` | shadow3d: every shadow of the sun, and its light let into a room |
| `no-hero-shadow` | shadow3d's hero part |
| `no-shadows` | all three |
| `no-lightmaps` | the light maps; rooms are lit by their lamps live |
| `no-environment` | the sky's environment map |
| `no-lamps` | every lamp |
| `no-lights3d` | lights3d; lamps shine as three's own lights, none casting |
| `sky-only` | lamps, lights3d, light maps and shadow3d's hero part |
| `minimal` | lamps, lights3d, light maps, shadow3d and the sky's environment |

What was done is the scene's `world.world3d.lit`: `{ preset, out, place }`. A preset world3d has not, a key that is not
one of the five, or a plugin put in rather than taken out, stops the page naming it, and so does a scene that gives
`lightingOverrides` with no `world.scenemanager.mods.scene` holding world3d.

On a dev page, world3d's panel has a `shapes3d outlines` checkbox: ticked, every shapes3d shape, the place's files of
shapes and every row of a shapes3d kind, is drawn as its edges in the game's scene (`world3d.outlines.ts`).

On a dev page, world3d's panel has a `lighting` list of every preset the scene can name. Picking one loads the page
again with `?lighting=<name>`, which the page lays into the scene it enters before the boot:

```js
import { lighting } from '#plugins/world3d/world3d.panel.ts'
lighting((await imported(enteredSimUrl)).scene)   // before boot and load; imported is '#engine/browser.ts''s
```

## The dev panel

A game's `dev.html` gets the god view from world3d's own panel, `world3d.panel.ts`: handed the page's lil-gui panel
once, then the page's plugins every frame, it builds a `world3d` folder for each new client whose scene has world3d.
The folder holds one checkbox, `god view`. Ticked, the screen is drawn from a second camera that flies anywhere (w a
s d along and across, e up, q down, Shift four times as fast, the right mouse button dragged to turn, the wheel for
its speed) while the game goes on as it was, every choice world3d makes (the room it is in, the rooms it draws, the
room's look, the sky's light let in) still made from the chase camera, and the player standing still. Over everything it draws
a green box round the room world3d says the camera is in, a yellow one round each other room it is drawing, and,
while the sky's light is let into a room, an arrow from the sky into that room in the sky's colour, and a white
circle outline at every landmark of the place's crowd, animals and bugs, and a mark at every light on the game's scene,
in its colour and dashed while it is off: a small three-ring star at each, a point light's reach as three rings, a
spot's cone and its inner cone (where its penumbra starts) out to its reach (5 m when it has none), a rectangle's outline
at its size with a metre out of its lit face, a directional light's arrow along its light, and a square round each
that casts shadows. `marks().lights` lists them. Ticked, it also turns on nav3d's lines of the
scene's graphs; unticked, it turns them off. The function handed back
also carries `god(on)`, `godAt(at, look)` and `marks()` for a script.

```js
import { panel as world3dPanel } from '#plugins/world3d/world3d.panel.ts'
const world3d = world3dPanel(gui)
// each frame, before page.frame
world3d(page.client?.plugins)
```

demo_world3d uses it.

## Integrating a solver

A stronghold solver becomes a scene of demo_world3d (`games/demo_world3d/`) in five files and one bake. Name the solver's key (`mansion`, `rome/countryside`, `winterfell/tavern`) and the scene's name (the folder and the `.scene.json`'s name, the key's last word is the usual one). The diner is the copy to follow: `diner.scene.json`, `diner.sim.ts`, `assets/diner/diner.field.json`, its line in `PLACES` and its entry in the manager.

The bake is world3d's own, `world3d.bake.ts`. A game's bake holds its places, one entry each, and one call, `bakePlaces(tools, game, places, process.argv[3])`, the way it holds one call to anim's `bakeRig`: `game` is its assets folder, its url, and for a place with people its verbs table and rig (demo_plants3d's conservatory and shop have neither). `bakePlaces` bakes every entry, or with a scene on the command (`yarn bake <game> <scene>`) that scene's alone, by `bakePlace`. Which files a place has, which of them are copied and which the catalogue names, comes from world3d's own parts (`PARTS`, `ROOMS`, `AREAS` in `world3d.sim.ts`, by `files`), so a part added to world3d reaches every game's bake with no line of the game's changed. An entry giving `materials` has the game's own materials composed into the place's looks file after the place's. `--skip` leaves parts of every place exactly as they are in the game's folder: `yarn bake <game> [<scene>] --skip model,nav,rooms,crowd,lightmap,anim`, any of the six. `model` is the Blender cut and the pack, and the looks and stack made from them (the glb, looks, clips, shapes3d, hollows, effects, hairs, interactions, areas and terrain layer). `nav` is the ways. `rooms` is the rooms and the world. `crowd` is the crowd file's clips and bodies. `lightmap` is the light bake. `anim` is anim's rig bake, which the game's bake calls after its places (`bakeRig`, `plugins/anim/README.md`): the bodies' glbs and the rig left as they are. A skipped part's files must already be in the game. The library's build runs only the steps the rest need, and none when model, nav and rooms are all skipped. The scene files and the field are written every time. demo_world3d's bake is the one to follow: `PLACES`, `GAME` and the call.

1. **Run the solver alone first**, from the library: `node stronghold/tree.mjs <key>`. Its listing says `solver`, `kit`, `thing` or `none` for every placed thing. A `none` is a key with no solver and no leaf (`stronghold/leafs/<key>.leaf.json`): pro-ng's compiler refuses it, `pro-ng has no kind for N placed things`, and nothing after it runs. Every `none` needs a solver or a leaf before the bake can pass. A placeholder leaf, `{ "kit": "placeholder", "size": [w, d, h] }`, does for a room or a thing whose kit item is not made (stronghold-solver skill, Placeholders). This is the library's work, never a workaround in the game.
2. **`games/demo_world3d/<scene>.scene.json`**: a copy of `diner.scene.json` with its name changed everywhere (`diner` to the scene's name). It holds the loader catalogue, the `world.world3d` row, and every other plugin's numbers. The bake writes `world.world3d.place` and the catalogue's entries for the place's files, so leave those as the copy has them. Every other world3d line comes from `world3d.scene.json` (What a scene gives, above), so the copy needs none. The place's root solver gives `w3d_world` (The world, above); copy the light lab's `WORLD` from its `rules.mjs`.
3. **`games/demo_world3d/<scene>.sim.ts`**: a copy of `diner.sim.ts` pointing at the new scene file. The sim's plugins and kinds are main's.
4. **`games/demo_world3d/assets/<scene>/<scene>.field.json`**: a copy of the diner's flat field (`assets/diner/diner.field.json`) with the name changed. A place on hills is laid on a field instead: its `PLACES` line gets `at: [x, z]`, the point on the field where the solver's (0, 0) stands (rome's).
5. **`demo_world3d.scene.json`**: the manager's `scenes` gets `"<scene>": { "file": "<scene>.scene.json", "suspend": true }`.
6. **`assets/demo_world3d.bake.ts`**: a line in `PLACES`, the list `bakePlaces` bakes, `{ stronghold: '<key>', folder: '<scene>', scene: '<scene>.scene.json', field: '<scene>/<scene>.field.json' }`. A solver's overrides go in a file named by `overrides:` (the light lab's). Where the player starts is an override in that file, `"<nav place's whole name>.world3d_playerStart": true`, the light lab's `"sun room.outside the door.world3d_playerStart": true`.
7. **Bake it**: `yarn bake demo_world3d <scene>`. It runs stronghold's `build.mjs` on the key, then pro-ng's build in Blender, and writes `<name>.art.*` into `assets/<scene>/`: every file `files` names: the glb, looks, clips, shapes3d, nav, hollows, effects, crowd, hairs, rooms, areas, the terrain layer and the refusals. It takes about two minutes. To see the solver's own error without Blender, run `node stronghold/build.mjs <key> <outdir> --config <asks.json>` from the library, `asks.json` being `{}`.
   **The baked art is never committed.** A place's glb alone runs to tens of MB (the cathedral's is 52 MB, the mansion's 48 MB), and every file the bake writes into `assets/<scene>/` comes back from `yarn bake demo_world3d <scene>`. Only the field (`<scene>.field.json`) is kept. The games repo's `.gitignore` ignores every glb under an `assets/` folder (`**/assets/**/*.glb`), so the glb is never added; give it also the place's folder, `/demo_world3d/assets/<scene>/*`, in the block above `!/demo_world3d/assets/*/*.field.json` (village, tavern, spire, house, lightlab, mansion and cathedral are there), so the rest of the bake stays out too.
8. **Look at it**: `yarn dev`, `localhost:5173/games/demo_world3d/dev.html?scene=<scene>`. The scene is only done when it has been looked at in Chrome (verifying-3d-visuals skill).
9. **Say so in `games/demo_world3d/README.md`**: one line where the other places are named.

A scene that starts you under the floor, or outside, has no player start: mark a nav place of the place with `world3d_playerStart` in the place's overrides file (its whole name as the solver names it, then `.world3d_playerStart`, `true`) and bake the place again.

Where it breaks, in the order the bake reaches it:

- `pro-ng has no kind for N placed things` (the compiler): `none` keys, step 1.
- `a join names "<room>/<exit>", which is not an exit of it` (`town_nav.py`): the solver joins the walk to an exit of a room that was not built. It follows from the same `none` rooms.
- `the verb <id> plays <file>, which no clip of player.rig.json is`, or `the person <p> is <model>, which no body of player.rig.json is` (the game's bake): the solver sends a verb or a person the rig has not got. The game's `assets/player.rig.json` takes the clip or the body.
- `<room>/<item>: Width 0.97 is under 1.0`, `its surround (1.15 m) runs past the wall's ends`, `Length 1.17 is under 1.6` (pro-ng, `room_shell`, `ceiling`, `doorway`): a room or corridor narrower than the kit's least. The kit's numbers are the library's to change (the mansion lowered `room_shell` and `ceiling` to 0.9 m and `doorway` to 0.9 m); a door's surround is its width plus 0.4 m, so a corridor needs at least that much inside its end walls, widen it in the solver's `rules.mjs`.
- A compound kit item that places a part with a required key it does not give (`still_room/preserve_shelves` placing `crock` with no `Glaze`) stops the measure of its leaf: fix the kit item.
- A solver that places a kit item with its own walls (the kitchen's `back_stairs`, which carries its well) must not also get a shell: give that room a solver whose shell is `null`.
- `<place>.refusals.json` holds what the solvers refused, each with its path. A refusal is an input to change in the solver's `rules.mjs`, not a break.
