// anim's mod for imprint3d (`addons/scenemanager`'s mods), the page's: the bodies anim plays, as what presses the soft
// ground. A scene with `world.imprint3d.mods: { contacts: ['anim'] }`, and anim listed before imprint3d.
//
// `contacts(plugins)`: every body anim has, wherever it is. One that stands gives its feet, each the sole of its own
// model (`world.anim.kinds.<kind>.feet`, `[{ from, to }]`, the ankle's bone and the toes', `imprint3d.shapes.ts`),
// which print where they are planted. One that lies limp gives its capsules, so it lies in a print of itself. A scene
// that names it while no kind of `world.anim` has feet throws.
import type { Plugins } from '#engine/browser.ts'
import type { Contact } from '#plugins/imprint3d/imprint3d.sim.ts'
import { feet, limb, skinsOf } from '#plugins/imprint3d/imprint3d.shapes.ts'
import { capsules } from './anim.gpgpu3d.ts'
import { animKind, numbersOf, readsOf } from './anim.sim.ts'

export function contacts(plugins: Plugins): Contact[] {
  const kinds = numbersOf(plugins.wire)?.kinds ?? {}
  if (!Object.values(kinds).some(k => k.feet)) throw new Error('world.imprint3d.mods.contacts names anim, and no kind of world.anim.kinds gives its feet')
  return plugins.wire.rows.flatMap(r => {
    const k = kinds[animKind(r)], root = k?.feet && plugins.anim.model(r.id)
    if (!root) return []
    if (r.data[readsOf(plugins.wire, animKind(r)).limp]) return capsules(plugins, r).map(c => limb(`anim ${c.key}`, c.a, c.b, c.radius))
    return feet(`anim ${r.id}`, skinsOf(root), k.feet!)
  })
}
