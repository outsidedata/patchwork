// walker's mod for imprint3d (`addons/scenemanager`'s mods), the page's: the bodies walker walks, as what presses the
// soft ground. A scene with `world.imprint3d.mods: { contacts: ['walker'] }`: for bodies drawn with no feet, a ball or a
// peg; one that anim, motion3d or puppet3d draws leaves the prints of its feet by theirs.
//
// `contacts(plugins)`: every row whose kind walks (`world.walker.kinds`), is on the ground and is not limp, a round foot
// of its kind's `radius` standing on its `pos`, pressing a furrow as it goes.
import type { Plugins } from '#engine/browser.ts'
import type { Contact } from '#plugins/imprint3d/imprint3d.sim.ts'
import { disc } from '#plugins/imprint3d/imprint3d.shapes.ts'
import { kindOf } from './walker.sim.ts'

export function contacts(plugins: Plugins): Contact[] {
  const kinds = plugins.wire.scene.world?.walker?.kinds as Record<string, { radius: number }> | undefined
  if (!kinds) throw new Error('world.imprint3d.mods.contacts names walker, and world.walker gives no kinds')
  return plugins.wire.rows.flatMap(r => {
    const k = kinds[kindOf(r)], pos = r.data.pos as number[]
    if (!k || r.data.limp || r.data.grounded === false || !Array.isArray(pos)) return []
    const shape = disc(k.radius), half = shape.length / 2
    return [{ key: `walker ${r.id}`, shape, from: [pos[0] - half, pos[1], pos[2]], to: [pos[0] + half, pos[1], pos[2]] }]
  })
}
