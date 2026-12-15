// motion3d's mod for clothing3d (`addons/scenemanager`'s mods). A scene with
// `world.clothing3d.mods: { bodies: ['motion3d'] }` puts clothing3d's clothes on the bodies motion3d draws.
//
// `bodies(plugins)` is each row motion3d draws whose model is built: its `id`, its model's root
// (`plugins.motion3d.model(id)`) and its row.
import type { Plugins } from '#engine/browser.ts'
import type { Body } from '#plugins/clothing3d/clothing3d.plugin.ts'

export function bodies(plugins: Plugins): Body[] {
  const out: Body[] = []
  for (const row of plugins.wire.rows) {
    const root = plugins.motion3d.model(row.id)
    if (root) out.push({ id: row.id, root, row })
  }
  return out
}
