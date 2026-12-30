---
name: using-lod3d
description: Use in core, or any clone of it, whenever lod3d comes up - trees, clumps, ferns, boulders, stones, crates or any item scattered round the camera by level of detail, `world.lod3d` (`mods`, `rings`, `budget`, `hollows`, `widest`, `remember`, `layers`), a layer's `on`, `rows`, `cell`, `spacing`, `count`, `ring`, `density`, `rules`, `clearing`, `size`, `spin`, `lean`, `sink`, `vary`, `use`, and its drawer words `mesh` (instances3d), `item` (item3d), `emitter` (particle3d); getting an item3d item into a lod3d layer (the items sheet, `"lod": true`, `world.item3d.items`, a layer's `item`), and choosing which level of detail is drawn in each ring - "the level of detail is too high in the first ring", "knock the first ring down to the cards", "draw cards from ring 0", "show the item up close and cards further out", an item's `card`, `shells` and `shadow`, a `mesh` look's `lods`, `rings`, `height(h)`; and standing it on terrain3d's land or shapes3d's shapes, making its trunks and rocks solid (`solid`, `tall`, `lod3d.walker.ts`, `lod3d.hitscan3d.ts`, `lod3d.box3d.ts`, `lod3d.cover3d.ts`, `lod3d.ragdoll3d.ts`), `hollows` (box3dvehicle's cars, world3d's buildings), prepared places (`terrain3d.mods.ready`), or lod3d throwing `has no behavior for`, `draws nothing`, `has no LOD card`, `shells ... is not a whole number`, `card ... is not a shell it draws`, `widest`, `remember`, or `is listed before`.
---

# Using lod3d

lod3d (`plugins/lod3d/`) puts things round the camera: forests, clumps, ferns, boulders, crates, lamps. It
places each layer's instances on surfaces (terrain3d's land, shapes3d's shapes) or round another layer's
instances, in tiles, and holds each tile in the ring its distance from the camera puts it in. The same
instances come out to the bit on the server, on every page and in every worker, so a rule on the server
asks for the trunks near a point and gets the trunks a seat sees. lod3d knows no ground and draws nothing:
the surfaces and the drawers each come from a mod. The facts are `plugins/lod3d/README.md`, its headers and
the tests beside it; `plugins/item3d/README.md` says every item3d number. Where this file disagrees with
them, they are right and this file is fixed.

It has no row and no prefab. A scene uses it by listing `lod3d` in `plugins` and giving `world.lod3d`. A scene of a
world3d place need give neither: the place's solver may hold the settings and the items they draw in
`<solver>.lod3d.json`, which the bake copies and world3d lays under the scene, the scene's own values standing
(`plugins/world3d/README.md`, Trees, rocks and shrubs; the light lab, in demo_world3d).

## The words, in one place

- **ring** (a **shell**): a distance band round the camera. `world.lod3d.rings` are metres, nearest first,
  each beyond the one before; ring 0 is the nearest, **the one the camera stands in**. Ring k of a layer
  reaches `rings[k]` metres, rounded up to whole tiles of the layer's `cell`.
- **level of detail**: what a layer draws in a ring. It is the layer's drawer word that decides, never
  `rings`: `mesh` draws ring k as the model's LOD `lods[k]`; `item` draws the item, or its **card**; `emitter`
  runs an effect.
- **card**: a flat picture of an item shot from its front on nothing, the cheapest way to draw it. Only an
  item3d item has one (below).
- **row**: one kind of thing a layer picks from (`"tall"`, `"small"`, a crate, a lamp), chosen by `weight`.
- **surface**: what a layer stands on, named by the mod that hands it: `land` (terrain3d); a shapes3d kind
  (`plinth`), every part of each of its shapes (a box's six faces, a cylinder's wall and ends, a plane's face), a
  layer keeping to its tops with a rule on `up` (`{ "q": "up", "lo": 0.6, "hi": 0.8 }`); or a kind's point,
  `<kind>.<point>` (`hedge.path`).

## Choosing what is drawn in each ring

This is the question that costs sessions the most time. **For an item3d item, the control is `item.card`**, a
number in the layer's `item`:

```json
"junipers": { "on": ["land"], "rows": { "juniper": {} }, "cell": 30, "spacing": 30, "seed": 601,
              "density": 0.5, "size": [1, 0.25],
              "item": { "shells": 3, "card": 1, "shadow": 140 } }
```

| Number | Means |
|---|---|
| `shells` | how many of `world.lod3d.rings` the item is drawn out to, nearest first. A whole number from 1 to `rings.length`. Default 1 |
| `card` | the ring from which each row is drawn as its item's LOD **card** in place of the item. Counting ring 0 as the nearest. A whole number from 0 to `shells` − 1. Left out, **every ring draws the item** |
| `shadow` | metres. A ring casts shadows when the ring before it ends inside `shadow` (the nearest ring counts from 0). Left out, every ring casts |

So, with `"shells": 3`:

| You want | Give |
|---|---|
| the item in every ring (the default) | no `card` |
| the item in ring 0, cards in rings 1 and 2 | `"card": 1` |
| **cards in every ring, even the one the camera stands in** ("knock the first ring down to the cards") | `"card": 0` |
| the item in rings 0 and 1, cards only in ring 2 | `"card": 2` |
| nothing past ring 1 | `"shells": 2` |

"The level of detail is too high in the first ring" for a layer of items is `"card": 0`. "Drop to cards one ring
sooner" is `card` one lower.

Things that follow from it:

- **`card` needs a card.** An item has one only when its entry in the items sheet says `"lod": true` and the game
  has been baked again (`yarn bake <game>`). A row whose item has none throws `item3d: the item <item> has no LOD
  card: give it "lod": true in the items sheet and bake it again`.
- **`card` is a ring number, `shells` a count.** `card` of 3 with `shells` 3 throws `card 3 is not a shell it
  draws, a whole number from 0 to 2`. `shells` over `rings.length` throws `shells … is not a whole number of up
  to <n> rings`.
- A still item is instanced, one draw a call and ring however many copies. One that moves (a skin, morph targets)
  is a copy of its own with its clips playing, **except from `card` out, where its card is instanced too**.
- The card is lod3d's alone. Nothing else draws it, and a card is never part of the item (`item3d.mesh` and
  `parts` leave it out, `item3d.card(item)` hands it).

For a **model** (`mesh`) the control is the layer's `lods`: `"mesh": { "asset": "firs", "lods": [0, 0, 3, 3], …
}` draws the model's LOD 0 in rings 0 and 1 and LOD 3 in rings 2 and 3, and the layer has `lods.length` rings, at
most `rings.length`. The model's meshes are named `<row>-<lod>[-<part>]`, so a LOD is whatever the model holds
under that number. `mesh` also needs `shadow` (metres, as an item's) and `leaf` (0 to 1, how far a card's normal
is bent toward up); `world.instances3d.cutout` is the alpha a see-through material is cut at, and `coverage` how
much a card's alpha gains per mip level. In place of `asset`, a `mesh` may give a word a mod of
`world.instances3d.mods.behaviors` delivers geometry for, drawn the same in every ring.
For an **emitter** the control is `shells`: `"emitter": { "effect": "fireflies", "at": [0, 1, 0], "shells": 1 }`
runs the effect in ring 0 only.

Changing `rings` moves where each ring ends, for every layer at once; it is the wrong tool for "less detail in
the first ring".

A camera that flies high should draw the ground under it coarse: the page calls `plugins.lod3d.height(h)` with
the camera's height over the ground, and shell k then reaches ⌈√(rings[k]² − h²) / cell⌉ tiles, and is gone
while `rings[k]` is not above `h`. `height(-1)` (the start) puts the shells back; any other number below 0
throws.

## Getting an item3d item in

Five things, in order. Each is one place.

1. **The items sheet.** Pro-ng's own, beside the game's bake: `games/<game>/assets/<game>.items.json`.

   ```json
   { "items": { "juniper": { "kind": "nature/moab/plants/juniper", "lod": true } } }
   ```

   An entry is the kit `kind`, its `keys`, and `"lod": true` if it should have a card.
2. **The bake.** The game's `<game>.bake.ts` runs the `items` tool, then the `looks` tool with the items'
   materials (`built.materials`; the cards' too). `yarn bake <game>` writes `assets/items/<item>.glb`,
   `<item>.item.json` (the sidecar), `<item>.shapes3d.json`, and for `"lod": true` `<item>_card.webp`
   (`games/demo_lod3d/assets/demo_lod3d.bake.ts` is the smallest one).
3. **The catalogue.** Two entries each, the glb a `binary`, the sidecar a `json`, both `preload`:

   ```json
   "juniper-glb":  { "type": "binary", "url": "/games/<game>/assets/items/juniper.glb", "preload": true },
   "juniper-item": { "type": "json", "url": "/games/<game>/assets/items/juniper.item.json", "preload": true }
   ```
   The looks file and its pictures (and their stack) are catalogue entries too, and `world.supershader3d.looks`
   names the looks.
4. **`world.item3d.items`.** `"item3d": { "items": { "juniper": { "glb": "juniper-glb", "file": "juniper-item" } } }`.
   Every row of an `item` layer is one of these names.
5. **The layer's `item` word** (above), and `"item3d"` in `world.lod3d.mods.behaviors`.

`item3d` is listed after `loader` and `supershader3d` and before `anim`, `motion3d`, `crowd3d` and `render3d`
(the other orders throw), and with `lod3d` after it, as demo_lod3d lists them. A plain glb is not an item: lod3d draws a glb through `mesh`
(instances3d), an item3d item through `item`.

## The layer's numbers

A layer is `{ use: [...] }` or the following. Every field of a layer that is not one of these is a drawer word.

| Field | What |
|---|---|
| `on` | surface names (`["land"]`), or one layer's name: the layer then stands round each of that layer's instances |
| `rows` | name to `{ weight?, solid?, tall?, sink? }`. `weight` how often it is picked (1). For `item`, the name is an item of `world.item3d.items`. For `mesh`, a row of the model (`tall`, `small`). `solid` and `tall` are for the mods that walk, shoot and drive round it |
| `cell`, `seed` | the tile's side in metres; the layer's own seed, a whole number |
| `spacing` | on surfaces: metres between the cells over a surface, one try a cell |
| `count`, `ring`, `jitter` | round a layer: `count` tries round each instance, each `ring` [inner, outer] metres out times that instance's size, set evenly round it and shaken by `jitter` (0 even, 1 anywhere). Not to be mistaken with `world.lod3d.rings` |
| `density` | the share of tries kept, 0 to 1, times the surface's `keep` there (terrain3d's paint `cover`: a road keeps none) |
| `rules` | `[{ q, lo, hi }]`, ramps the keep is multiplied by. `q`: `up` (the normal's y), `height` (the foot's y), or anything the surface answers: for the land, terrain3d's land record (`slope`, `wet`, `layer:meadow`, `biome:…`). `lo` above `hi` inverts it |
| `clearing` | metres across x and z from the origin inside which no foot is kept |
| `size` | `[base, spread]`: base + h·spread for a roll h from 0 to 1, base above 0. Round a layer, times the parent's size |
| `spin`, `lean`, `sink`, `vary` | share of a turn about its up (1); 0 upright to 1 along the surface's normal (left out: the drawer's own); `[base, spread]` share of the height pushed in; how far its grey strays from 1 |

`use` makes one entry of several layers: `"grove": { "use": ["firs", "fireflies"], "on": ["land"] }` is
`grove/firs` and `grove/fireflies`, each on this `on` where it gives one, and a used layer that stands on
another layer of the same `use` stands on that sibling's copy. A layer a `use` names is drawn only through it.
A `use` that names no layer, names itself through others, or lists none throws.

A layer that gives **more than one word** is drawn once for each over the same instances, held out to the ring
of the most shells any of them draws. A layer that gives no word a mod draws, or one none draws, throws.

## Stood on, drawn by, solid to

Each is a mod the scene names; nothing is on until it is.

| Wants | Scene line | Gives |
|---|---|---|
| land | `lod3d.mods: { surfaces: ["terrain3d"], seen: ["terrain3d"], behaviors: ["terrain3d"] }` | the surface `land`: a foot at the land's height, its normal off it, kept by the paint's `cover`, rules over the land record (`layer:<name>` too: trees stand on the meadow that is drawn). `seen` hands the page's land and its workers |
| shapes | the same lines with `"shapes3d"` | every part of every shape, under its kind's name (a box's `top`, `bottom`, `±x`, `±z`; a cylinder's `wall`, `top`, `bottom`; a plane's `face`), and every point as `<kind>.<point>` |
| models | `behaviors: ["instances3d"]`, `"instances3d": { "cutout": 0.45, "coverage": 0.25 }` | `mesh`: `asset` or a word, and `lods`, `shadow`, `leaf`, all required |
| items | `behaviors: ["item3d"]`, item3d listed | `item` |
| effects | `behaviors: ["particle3d"]`, `world.particle3d.effects` | `emitter`: `{ effect, at?, scale?, shells? }` on each instance held near enough, `at` metres off the foot times its size |
| no instance inside a car | `lod3d.mods.hollows: ["box3dvehicle"]` and `world.lod3d.hollows: <most boxes, above 0>` | the cars' boxes. Without `world.lod3d.hollows` above 0 it throws |
| none inside a building | `mods.hollows: ["world3d"]` and `world.lod3d.hollows` above 0 | the place's buildings as boxes from its hollows file, a metre under each to its top |
| bodies walk round them | `world.walker.mods: { fixed: "lod3d" }` (or `solids`) | each solid instance a circle of radius `solid`·size |
| shots stop at them | `world.hitscan3d.mods.solids: ["lod3d"]` | |
| cars and crates hit them | `world.box3d.mods.props: ["lod3d"]` | a fixed capsule, or a sunk ball, in each of box3d's ground chunks, so box3d also needs `chunk` and a `ground` mod; a solid row with no `tall` throws |
| cover | `world.cover3d.mods.solids: ["lod3d"]` | somewhere to hide |
| limp bodies lie on them | `world.ragdoll3d.mods.solids: ["lod3d"]` | |

A solid instance is of a row that gives **`solid`** (and `tall` for box3d). A scene that names lod3d in those
mods while no row gives `solid` has bodies, shots and cars pass through every trunk, and nothing says so.
`games/demo_rpg3d/gym.scene.json` names lod3d in walker's `solids` and hitscan3d's, with `widest` and `remember`
and no layers; the wiring is proven in `walker.sim.test.ts`, `hitscan3d.sim.test.ts`,
`cover3d.sim.test.ts` and `lod3d.sim.test.ts`. The server's (walker, hitscan3d, box3d, cover3d) also need
`world.lod3d.widest` (the widest `solid`·size circle of any instance, metres, at least 0) and
`remember` (how many tiles the server keeps, a whole number above 0); either missing or wrong throws, naming it.

`world.lod3d.budget` is the milliseconds a frame the page spends taking tiles new to reach, nearest the camera
first, at least one tile. `plugins.lod3d.layers()` is each layer's `{ layer, held }`, every held tile's `things`:
what is held now, to read from a dev page or a test.

A prepared place (a cut, a teleport, a respawn) waits on lod3d with `world.terrain3d.mods: { ready: ["lod3d"] }`
(and terrain3d's `preload`, and `world.loader.mods.ready: ["terrain3d"]` for the loading screen to wait too,
`using-the-loader`).

## A whole scene

Cut from `games/demo_lod3d/main.scene.json`: models (`firs`, ring by ring), an item (`juniper`, its card from
ring 1), an effect (`fireflies` round the firs), the land they stand on.

```json
"plugins": ["loader", "scenemanager", "player", "supershader3d", "terrain3d", "item3d", "instances3d",
            "particle3d", "lod3d", "solids", "environment3d", "render3d"],
"world": {
  "loader": { "assets": {
    "land":    { "type": "json", "url": "/games/demo_lod3d/assets/land.json", "preload": true },
    "looks":   { "type": "json", "url": "/games/demo_lod3d/assets/main.looks.json", "preload": true },
    "main_pictures": { "type": "texture", "url": "/games/demo_lod3d/assets/looks/main.pictures.ktx2", "preload": true },
    "effects": { "type": "json", "url": "/games/demo_lod3d/assets/effects.json", "preload": true },
    "firs":    { "type": "model", "url": "/games/demo_lod3d/assets/firs.glb" },
    "juniper-glb":  { "type": "binary", "url": "/games/demo_lod3d/assets/items/juniper.glb", "preload": true },
    "juniper-item": { "type": "json", "url": "/games/demo_lod3d/assets/items/juniper.item.json", "preload": true }
  } },
  "supershader3d": { "looks": "looks" },
  "terrain3d": { "field": "land", "rings": [{ "reach": 64, "seg": 256 }, { "reach": 320, "seg": 128 }, { "reach": 2000, "seg": 100 }],
                 "shadowReach": 64, "budget": 8, "preload": true },
  "item3d": { "items": { "juniper": { "glb": "juniper-glb", "file": "juniper-item" } } },
  "instances3d": { "cutout": 0.45, "coverage": 0.25 },
  "particle3d": { "effects": "effects", "hold": 1 },
  "lod3d": {
    "mods": { "surfaces": ["terrain3d"], "seen": ["terrain3d"],
              "behaviors": ["terrain3d", "instances3d", "particle3d", "item3d"] },
    "rings": [60, 140, 320, 800],
    "budget": 3,
    "layers": {
      "grove": { "use": ["firs", "fireflies"], "on": ["land"] },
      "firs": {
        "on": ["land"], "cell": 20, "spacing": 20, "seed": 91, "density": 0.45,
        "rows": { "tall": { "weight": 5, "solid": 0.35 }, "mid": { "weight": 3, "solid": 0.35 }, "small": { "weight": 2, "solid": 0.35 } },
        "size": [0.75, 0.8], "vary": 0.18,
        "mesh": { "asset": "firs", "lods": [0, 0, 3, 3], "shadow": 140, "leaf": 0.55 }
      },
      "fireflies": {
        "on": ["firs"], "cell": 20, "seed": 77, "count": 1, "ring": [0, 0.5], "density": 0.6, "size": [1, 0],
        "rows": { "glow": {} },
        "emitter": { "effect": "fireflies", "at": [0, 1, 0] }
      },
      "junipers": {
        "on": ["land"], "cell": 30, "spacing": 30, "seed": 601, "density": 0.5, "size": [1, 0.25],
        "rows": { "juniper": {} },
        "item": { "shells": 3, "card": 1, "shadow": 140 }
      }
    }
  }
}
```

Left out of the cut: shapes3d (its kinds and actors, and `"shapes3d"` in `surfaces`, `seen` and `behaviors`),
`widest` and `remember`, and the prefabs and actors. The whole game is `games/demo_lod3d` (it also lists `chasecamera3d` and `stats`, and its seat flies the camera
over the land); its test is `demo_lod3d.sim.test.ts`.

To drop the junipers' first ring to cards: `"card": 0` in `junipers.item`, then look at it.

## What it throws

| Text | Why |
|---|---|
| `lod3d stands nothing on nothing, and world.lod3d.mods.<key> names no plugin` | `surfaces`, `seen` or `behaviors` missing |
| `lod3d has no behavior for <surface>, of the word <word>: no plugin world.lod3d.mods.behaviors names delivers it` | a surface whose mod did not deliver its word (name `terrain3d` or `shapes3d` under `behaviors` as well) |
| `<layer> draws nothing: it gives no word a plugin world.lod3d.mods.behaviors names draws` | a layer with no `mesh`, `item` or `emitter` the scene's mods deliver |
| `<layer> gives <word>, which is no field of a layer and which no plugin … names draws` | a word nothing delivers: its plugin missing from `behaviors` |
| `lod3d layer <l> draws items through item3d, which this scene does not list` (`… a mesh through instances3d …`, `… an emitter through particle3d …`) | the drawer's plugin not in `plugins` |
| `lod3d layer <l> draws its row <row> as an item, and world.item3d.items has no item <row>` | a row of an `item` layer that is no item |
| `item3d: the item <item> has no LOD card: give it "lod": true …` | `card` given and the item has none |
| `… has <k>, and an item's numbers are shells, shadow and card` | any other number in `item` |
| `… gives a shape, and a lod3d layer draws a model or a word` | a `mesh` look with `shape` |
| `lod3d rings … are not metres, each beyond the one before` | `rings` not ascending |
| `lod3d is listed before <p>, whose surfaces it reads that frame` | list lod3d after that `seen` plugin (terrain3d) |
| `lod3d holds its instances round render3d's camera, and this scene does not list render3d` | list render3d |
| `<layer> lods … are not a LOD for each …`, `shadow … is not metres from 0`, `leaf … is not a share from 0 to 1` | a `mesh` missing one of them, or more `lods` than `rings` |
| `lod3d is handed hollows, and world.lod3d.hollows … is not a whole number above 0` | `mods.hollows` with no `hollows` count |
| `lod3d widest …` / `lod3d remember …` | the solids mods without those two numbers |
| `lod3d's solid at […] has no tall` | `box3d`'s `props` with a solid row that has no `tall` |
| `lod3d's height … is not -1 or a number of metres at or above 0` | `height(h)` with a bad number |

## Common mistakes

| Mistake | Fix |
|---|---|
| "Lower the detail in ring 0" by editing `rings` | `rings` are distances. Items: `item.card`. Models: `mesh.lods`. Emitters: `shells` |
| `card` set, item has no card | `"lod": true` in the items sheet, `yarn bake <game>` |
| `card` written as a count (`"card": 3` for three rings) | it is the ring it starts on, 0 to `shells` − 1 |
| Cards expected without `"shells"` | `shells` defaults to 1: one ring, and `card` can only be 0 |
| A plain glb as an `item` row | a glb goes through `mesh`; an item is made by the items tool |
| `item3d` not in `behaviors` | `item` is then a word nothing draws; it throws |
| Solid trunks that bodies walk through | the row gives no `solid`, or `lod3d` is not in the walker's `fixed` |
| Trees on the rock inside the meadow | a rule on `layer:meadow` (what is drawn), not `biome:meadow` |
| Grass blades | grass3d's (`using-grass3d`); lod3d is for trees, clumps, rocks and items |
| lod3d listed before terrain3d, or after render3d | after every `seen` plugin with a page half (terrain3d; it throws otherwise), and before render3d (after it, nothing throws and it is held round last frame's camera) |

## Proving it

Beside the plugin, one at a time with `yarn vitest run <file>`: `plugins/lod3d/lod3d.sim.test.ts`,
`lod3d.plugin.test.ts`, `plugins/item3d/item3d.lod3d.test.ts` (the card, line 135 on),
`plugins/instances3d/instances3d.lod3d.test.ts`, `plugins/particle3d/particle3d.lod3d.test.ts`,
`plugins/world3d/world3d.lod3d.test.ts`. A change to a layer is looked at in Chrome (`verifying-3d-visuals`):
`games/demo_lod3d`.

Related: `using-terrain3d` (the land and its record), `using-shapes3d` (shapes as surfaces), `using-grass3d`
(ground cover), `using-render3d`, `using-supershader3d` (the looks the items are drawn in), `building-a-level`
(where a game's trees grow), `connecting-plugins-using-mods` (why lod3d draws nothing itself),
`using-3d-physics` (the solids mods).
