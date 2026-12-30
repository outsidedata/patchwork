// imprint3d's mod for terrain3d (`addons/scenemanager`'s mods), the page's. A scene with
// `world.terrain3d.mods: { bends: ['imprint3d'] }` has terrain3d's ground drawn pressed down where something has left
// a print in it, and moved nowhere else: `bends(plugins)` is imprint3d's `bend()`, undefined until it has a land.
import type { Plugins } from '#engine/browser.ts'
import type { Bend } from '#plugins/terrain3d/terrain3d.plugin.ts'

export const bends = (plugins: Plugins): Bend | undefined => plugins.imprint3d.bend()
