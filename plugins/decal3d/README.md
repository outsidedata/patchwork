# decal3d

Marks pressed into what the page draws: a bullet's hole, a blast's scorch, a splash of paint. Each mark
is cut out of the triangles of the thing it lands on, so it wraps round a box's corner, curves round a
pillar, lies on the bumps of the land, and bends with a skinned body, and it goes wherever that thing
goes. A mark is the page's alone: no row, no server half, nothing sent to a seat.

## Why use it

A flat quad, a particle, laid where a shot lands floats off a curve, hangs over a corner and slides off
anything that moves. decal3d marks the surface itself.

## How it works

`plugins.decal3d.stamp(look, at, normal)` casts a ray into the surface along −`normal` through
render3d's scene, finds the thing it meets, and asks that thing's word for the mark: the word's behavior
cuts the thing's triangles to the mark's box (`decal3d.cut.ts`) and says what the mark hangs from.
decal3d knows no surface itself. The words come from the plugins that draw:

- render3d (`render3d.decal3d.ts`): `Mesh` (hung from the mesh), `SkinnedMesh` (bound to its skeleton),
  `InstancedMesh` (following its instance), and `words`, which names three's drawn things.
- terrain3d (`terrain3d.decal3d.ts`): `land`, which its rings carry, cut again when a ring is rebuilt.

Marks come from:

- guns3d: the `mark` look word, `{ <what>: look }`, delivered by `decal3d.guns3d.ts`.
- volley3d: a pattern's look `mark`, pressed through `world.volley3d.mods.mark: 'decal3d'`
  (`decal3d.volley3d.ts`).
- any look or plugin of a game, calling `stamp`.

## Using it

```json
"world": {
  "loader": { "assets": {
    "marks": { "type": "json", "url": "/games/<game>/assets/marks.decal3d.json", "preload": true },
    "hole": { "type": "texture", "url": "/games/<game>/assets/hole.png" }
  } },
  "decal3d": { "looks": "marks", "most": 400, "mods": { "words": ["render3d"], "behaviors": ["render3d", "terrain3d"] } }
},
"plugins": ["loader", "terrain3d", "solids", "decal3d", "render3d"]
```

A look in the looks file: `{ map, normal?, size, scale?, deep, angle, spin, colour, roughness?,
metalness?, opacity?, life, fade, lift }`, every field in the header of `decal3d.plugin.ts`. decal3d is
listed before render3d, and after whatever draws and moves what it marks.

## Where to try it

`games/demo_guns3d`: the G95's bullet holes and the G95-L's burns in the land (guns3d's `mark` look word),
and the PG-7V's scorch where it bursts (volley3d's pattern look `mark`). Its pictures are stills rendered by
the bake's `flipbooks` (`assets/marks/marksConfig.json`).

`games/demo_render3d`, its `marks` scene: guns firing holes, paint splats, scorches and cracks into a crate,
a pillar, balls, things circling and swaying skinned fronds, by `stamp`. Its four pictures are flipbooks
stills too (`assets/marks/marksConfig.json`).

## Words

decal, mark, bullet hole, scorch, splat, paint, blood, projected decal, mesh decal, skinned decal,
`stamp`, `looks`, `most`, `words`, `behaviors`, `land`
