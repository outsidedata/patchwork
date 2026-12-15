// item3d's mod for plants3d (`addons/scenemanager`'s mods), the page's. A scene with `world.plants3d.mods: { badges:
// 'item3d' }` hangs item3d's items over its plants as their badges (`world.plants3d.badges`,
// `plugins/plants3d/plants3d.plugin.ts`): `badges(plugins)` hands plants3d item3d's `ready(item)` and `mesh(item)`,
// a new copy of the item of that name of `world.item3d.items`, in supershader3d's looks, for plants3d to place.
import type { Plugins } from '#engine/browser.ts'
import type { Badges } from '#plugins/plants3d/plants3d.plugin.ts'

export const badges: Badges = (plugins: Plugins) => ({
  ready: item => plugins.item3d.ready(item),
  mesh: item => plugins.item3d.mesh(item),
})
