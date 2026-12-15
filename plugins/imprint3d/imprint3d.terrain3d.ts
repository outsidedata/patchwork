// imprint3d's mod for terrain3d (`addons/scenemanager`'s mods), the page's.
//
// A scene with `world.terrain3d.mods: { bends: ['imprint3d'] }` has terrain3d's drawn surface bent by imprint3d
// (terrain3d's Bends, `terrain3d.plugin.ts`): `bends(plugins)` is imprint3d's browser half's `bend()`, the GLSL
// that presses the land down where something has pressed a ground, and moves it nowhere else, and its
// uniforms, undefined until imprint3d has its window (`imprint3d.plugin.ts`, The bend).
//
// A scene with `world.terrain3d.mods: { ready: ['imprint3d'] }` counts a place terrain3d prepares as done only
// once imprint3d's share of it is done too, so a cut or a teleport lands on soft ground already there.
// `ready(plugins)` is imprint3d's `ready()`: whether every block of the ground it would hold round the place is
// filled, before the camera arrives, or held, after (`imprint3d.plugin.ts`, Prepared places). The place reaches
// imprint3d through terrain3d's own mod for it, `land`'s `prepared` (`terrain3d.imprint3d.ts`).
import type { Plugins } from '#engine/browser.ts'
import type { Bend } from '#plugins/terrain3d/terrain3d.plugin.ts'

export const bends = (plugins: Plugins): Bend | undefined => plugins.imprint3d.bend()

export const ready = (plugins: Plugins): boolean => plugins.imprint3d.ready()
