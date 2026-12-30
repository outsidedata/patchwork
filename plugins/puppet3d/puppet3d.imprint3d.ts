// puppet3d's mod for imprint3d (`addons/scenemanager`'s mods), the page's: the bodies puppet3d draws, as what presses
// the soft ground. A scene with `world.imprint3d.mods: { contacts: ['puppet3d'] }`, and puppet3d listed before imprint3d.
//
// `world.puppet3d.feet` is `{ <kind>: [{ from, to }, …] }`: each foot the bone whose name ends with `from`, its ankle,
// and the one that ends with `to`, its toes. `contacts(plugins)`: every body of such a kind, wherever it is, gives its
// feet, each the sole of its own model (`imprint3d.shapes.ts`), which print where they are planted. A scene that names
// it and gives no feet throws.
import type { Plugins } from '#engine/browser.ts'
import type { Contact } from '#plugins/imprint3d/imprint3d.sim.ts'
import { feet, type Foot } from '#plugins/imprint3d/imprint3d.shapes.ts'

export function contacts(plugins: Plugins): Contact[] {
  const kinds = plugins.wire.scene.world?.puppet3d?.feet as Record<string, Foot[]> | undefined
  if (!kinds) throw new Error('world.imprint3d.mods.contacts names puppet3d, and world.puppet3d gives no feet')
  return plugins.wire.rows.flatMap(r => (kinds[r.kind] ? feet(`puppet3d ${r.id}`, plugins.puppet3d.bodies(r.id), kinds[r.kind]) : []))
}
