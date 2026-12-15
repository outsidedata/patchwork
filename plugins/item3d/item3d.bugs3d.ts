// item3d's mod for bugs3d (`addons/scenemanager`'s mods), the page's. A scene with `world.bugs3d.mods: { items: 'item3d' }`
// draws every bug as an item of `world.item3d.items` (`plugins/bugs3d/bugs3d.plugin.ts`): `items(plugins)` hands bugs3d
// item3d's `ready(item)`, `mesh(item)` and `pose(object, clips)`, for a bug drawn alone, and `rig(item)`, for the members
// of a swarm drawn on the GPU, and `material(call, surface)`, a new material of that call from supershader3d dressed
// with bugs3d's surface (`surfaced`), which places and poses each member.
import type { Plugins } from '#engine/browser.ts'
import type { Items } from '#plugins/bugs3d/bugs3d.plugin.ts'
import type { Call } from '#plugins/supershader3d/supershader3d.plugin.ts'

export const items: Items = (plugins: Plugins) => ({
  ready: item => plugins.item3d.ready(item),
  mesh: item => plugins.item3d.mesh(item),
  pose: (object, clips) => plugins.item3d.pose(object, clips),
  rig: item => plugins.item3d.rig(item),
  material(call, surface) {
    const material = plugins.supershader3d.surfaced(call as Call, surface)
    if (!material) throw new Error(`item3d: a bug bugs3d draws draws ${call} triangles, and supershader3d has no ${call} material`)
    return material
  },
})
