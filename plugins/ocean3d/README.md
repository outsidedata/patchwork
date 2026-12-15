# ocean3d

A spectral FFT ocean that is the same on every machine: JONSWAP wind sea and swell in several
cascades, Gerstner-style horizontal chop, foam from the surface's folding, shoaling over the seabed,
a sea that swells and calms with the sky's wind, and `waveAt` / `floatAt` so the server floats boats,
buoys and bodies on exactly the waves every seat draws.

## Why use it

Use ocean3d for open water in a 3D game: a sailing or boating game, an island, a coastline, a naval
battle, a flight game over the sea. The server and every page build the same spectrum from the same
numbers and evolve it on the same clock, so a boat bobbing on the server bobs on the wave the player
sees, and the sea repeats exactly every `repeat` seconds.

## How it works

**Server half (`ocean3d.sim.ts`).** One `ocean3d` row per scene carries `t` alone, the sea's clock,
`t += dt` each step wrapped into `[0, repeat)`. Every other number is `world.ocean3d`.

- The spectrum: two JONSWAP lobes (wind at `windSpeed`, `windDeg`, `fetchKm`; swell at `swellScale`,
  `swellDeg`) with TMA depth correction and directional spreading. Each cascade is a 256 × 256 grid
  over a tile of `patches[c]` metres, keeping its own band of wavelengths (`bands`), seeded from
  `seed` so moving a band edge never reshuffles the sea. Every frequency is put on a whole multiple of
  2π/`repeat`, so the sea repeats exactly.
- Cascade 0's 96 strongest ± pairs (`KEPT`) are the waves the server sums: `waveAt(w, x, z, ground)`
  is the height of the drawn surface over a point, inverting the chop with three fixed-point steps;
  `floatAt(w, x, z, span, ground)` is `{ y, normal }` from four corners of a `span` square, so a float
  does not bob on ripples shorter than itself.
- `shoal(sea, depth)` grows the sea from `shoalFloor` to full over `shoalDepth` metres of water, so
  waves flatten toward the shore.
- `ampAt(w)`: every wave is scaled by `amp·(floor + (1 − floor)·min(1, wind/windRef))` with the wind
  the `wind` mod hands, so the sea follows the weather without remaking the spectrum.
- `spectrumOf(w)` is memoised per truth by the numbers the spectrum reads.

**Browser half (`ocean3d.plugin.ts`).** The same spectrum made again in this client, evolved per
cascade per frame on the GPU (evolve, inverse FFT with radix-2×2 butterflies, assemble displacement,
derivatives and a foam history from the Jacobian), mipmapped so far water calms instead of crawling.
It is drawn on an exponential polar disc recentred on the camera snapped to its innermost ring, with a
depth pre-pass (so render3d's `ao` sees the waves), a shadow the waves cast (a crest shades a hull),
and a transparent colour pass drawn before every other see-through thing, so smoke, spray and glass
in front of the sea are drawn over it: Fresnel sky
reflection, a deep and scatter body with sun glow, a Blinn glint, foam with bubble noise, and alpha
that shows the seabed in shallows and fades at the shore, then three's tone mapping and the scene's
fog. A seabed depth tile around the camera is baked from the land and re-baked in slices as the
camera moves or the land is edited. Nothing interpolates: the waves are at the row's `t`.

**Things in the water.** The sea draws its own foam round each thing that stands at its surface: full
at the thing and none `wash.width` metres of water from it, measured from the drawn surface, waves and
all, so the foam's edge rises and falls on the thing as each wave passes. The things come from the
plugins `world.ocean3d.mods.things` names, each `{ <word>: <numbers> }`, and what the sea does for a
word from the plugins `mods.behaviors` names; the sea has no word of its own. They are asked once, when
the sea is built: a thing that moves afterwards is not followed. Those within `wash.rise` of still
water are kept, and the `wash.count` nearest the camera are drawn round. A pixel of sea skips every
thing whose circle on the ground it is outside, so open water pays nothing for them.

## Using it

1. List `ocean3d` before `render3d`, and after the plugins its `light` and `land` mods come from. Add
   one `ocean3d` row (prefab `{ "t": 0 }`).
2. Give `world.ocean3d` the sea's numbers (`windSpeed`, `windDeg`, `fetchKm`, `swellScale`,
   `swellDeg`, `amp`, `chop`, `foamRecovery`, `seed`, `patches`, `shoalDepth`, `shoalFloor`, `repeat`,
   `weather`), the look's (`deep`, `scatter`, `glow`, `glowPower`, `glint`, `glintPower`,
   `foamColour`, `foamJ`, `bubbles`, `bubbleEdge`, `alpha`, `clearDepth`, `rings`, `segs`, `far`,
   `depthHalf`, `depthMax`, `depthRes`, `depthRows`), a fixed `light` when no light mod is named, and
   `mods: { wind, land, light }`. For foam round what stands in the water, `mods: { things, behaviors }`
   and `wash: { width, count, rise }`.
3. In a boat's rule: `const { y, normal } = floatAt(w, x, z, span, { depth: (x, z) => depthAt(w, x, z) })`.

## Plugins it works with

- **skydome3d**: the mods `skydome3d.ocean3d.ts` (`mods: { light: 'skydome3d', wind: 'skydome3d' }`)
  draw the sea in the sky's sun and sky colours and raise it with the sky's wind.
- **terrain3d**: the mod `terrain3d.ocean3d.ts` (`mods: { land: 'terrain3d' }`) is the seabed the sea
  shoals over, and its edits trigger a re-bake; terrain3d's `depthAt` is the server's ground.
- **shapes3d**: the mod `shapes3d.ocean3d.ts` (`mods: { things: ['shapes3d'], behaviors: ['shapes3d'] }`)
  hands the sea its boxes, cylinders, planes and hyperplanes, and the sea foams round each at the
  waterline. demo_ocean3d's `pier` scene shows it.
- **swimmer3d**: the mod `ocean3d.swimmer3d.ts` (`world.swimmer3d.mods: { surface: 'ocean3d' }`)
  hands `floatAt` as the surface swimmers float on, so they ride the swell every seat draws.
- **render3d**: the scene, the camera, the reversed depth and `ao` it draws for.
- **math**: deterministic maths, so the server's waves are the GPU's.

## Keywords

ocean, sea, water, waves, FFT ocean, Tessendorf, spectral ocean, JONSWAP, TMA, swell, wind waves,
cascades, choppy waves, Gerstner, displacement, foam, whitecaps, Jacobian, shoaling, shoreline,
shallow water, seabed, Fresnel, reflection, sun glint, buoyancy, floating, boat, ship, buoy,
deterministic waves, weather, storm, calm, three.js, `waveAt`, `floatAt`, `world.ocean3d`

**Surf.** `world.ocean3d.surf` turns on breakers at every shore that faces the swell (the keys are in
the plugin's header, under Surf). They are read off one shore map covering the square `at` ± `half` at
`res` texels, baked from the land. The page bakes it from the `land` mod; the server bakes it from
the `depth` mod (`world.ocean3d.mods: { land: 'terrain3d', depth: 'terrain3d' }`). `waveAt` and
`floatAt` add the same breaker that is drawn. A missing or out-of-range key throws, naming the key.
demo_ocean3d's `beach` scene is the example.

**The dev panel.** `ocean3d.panel.ts` puts every number of `world.ocean3d` on a game's dev page, the
way grass3d's panel does (its header shows how to use it): sea, weather, look, fixed light, disc and
seabed tile, time and view, and surf, plus buttons to copy the settings and reset them.
demo_ocean3d's `dev.html` uses it.
