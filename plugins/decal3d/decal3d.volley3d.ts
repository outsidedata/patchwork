// decal3d's mod for volley3d (`addons/scenemanager`'s mods), the page's. A scene with
// `world.volley3d.mods: { mark: 'decal3d' }` has each round whose pattern's look gives a `mark` press
// a mark of decal3d's look of that name where it met something, into the face it met: a rocket's
// scorch on the wall it struck. `mark(plugins, look, at, normal)` presses it, nothing until decal3d has
// read its looks file.
import type { Plugins } from '#engine/browser.ts'

export function mark(plugins: Plugins, look: string, at: number[], normal: number[]) {
  const d = plugins.decal3d
  if (!d.ready()) return
  d.stamp(look, at, normal)
}
