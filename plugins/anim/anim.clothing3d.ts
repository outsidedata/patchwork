// anim's mod for clothing3d (`addons/scenemanager`'s mods). A scene with
// `world.clothing3d.mods: { bodies: ['anim'] }` puts clothing3d's clothes on the bodies anim draws.
//
// `bodies(plugins)` is each row anim draws whose model is built: its `id`, its model's root
// (`plugins.anim.model(id)`) and its row.
import type { Plugins } from '#engine/browser.ts'
import type { Body } from '#plugins/clothing3d/clothing3d.plugin.ts'

export function bodies(plugins: Plugins): Body[] {
  const out: Body[] = []
  for (const row of plugins.wire.rows) {
    const root = plugins.anim.model(row.id)
    if (root) out.push({ id: row.id, root, row })
  }
  return out
}
