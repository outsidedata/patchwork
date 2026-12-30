// item3d's mod for decal3d (`addons/scenemanager`'s mods), the page's. A scene with `world.decal3d.mods: { sources:
// ['item3d'] }` presses every picture an item hangs onto it: each picture of an item's sidecar (`{ look, at, dir, up
// }`, the kit kind's pictures as pro-ng wrote them) is a mark of decal3d's, of its look, at its point, pressed along
// its way and turned so its top is up, for every loose copy of the item drawn (`item3d.marks()`). decal3d presses it
// once and hangs it on the copy, so it moves with it, and takes it away with the copy.
import type { Plugins } from '#engine/browser.ts'
import type { Sources } from '#plugins/decal3d/decal3d.plugin.ts'

export const sources: Sources = (plugins: Plugins) => plugins.item3d.marks()
