// motion3d's mod for imprint3d (`addons/scenemanager`'s mods), the page's: the bodies motion3d draws, as what presses
// the soft ground. A scene with `world.imprint3d.mods: { contacts: ['motion3d'] }`, and motion3d listed before imprint3d.
//
// `contacts(plugins)`: every body motion3d has, wherever it is. One that stands gives its feet, each the sole of its own
// model (`world.motion3d.kinds.<kind>.feet`, `[{ from, to }]`, the ankle's bone and the toes', `imprint3d.shapes.ts`),
// which print where they are planted. One that lies limp gives its capsules, so it lies in a print of itself. A scene
// that names it while no kind of `world.motion3d` has feet throws.
import type { Plugins } from '#engine/browser.ts'
import type { Contact } from '#plugins/imprint3d/imprint3d.sim.ts'
import { feet, limb, skinsOf } from '#plugins/imprint3d/imprint3d.shapes.ts'
import { capsules } from './motion3d.gpgpu3d.ts'
import { playKind, readsOf } from './motion3d.play.ts'
import type { Numbers } from './motion3d.sim.ts'

export function contacts(plugins: Plugins): Contact[] {
  const kinds = (plugins.wire.scene.world?.motion3d as Numbers | undefined)?.kinds ?? {}
  if (!Object.values(kinds).some(k => k.feet)) throw new Error('world.imprint3d.mods.contacts names motion3d, and no kind of world.motion3d.kinds gives its feet')
  return plugins.wire.rows.flatMap(r => {
    const of = playKind(r), k = kinds[of], root = k?.feet && plugins.motion3d.model(r.id)
    if (!root) return []
    if (r.data[readsOf(plugins.wire, of).limp]) return capsules(plugins, r).map(c => limb(`motion3d ${c.key}`, c.a, c.b, c.radius))
    return feet(`motion3d ${r.id}`, skinsOf(root), k.feet!)
  })
}
