// supershader3d's mod for clothing3d (`addons/scenemanager`'s mods), the page's. A scene with
// `world.clothing3d.mods: { looks: 'supershader3d' }` has clothing3d draw every piece of clothing on every
// body as one mesh in the scene's one shader: `looks(plugins)` is `{ idOf(name), callOf(name), material(call) }`,
// a material's number in the looks file, the draw call that draws it, and that call's material; each
// undefined for a name the file does not hold, or while the file has not landed, so clothing3d waits to
// build its mesh. supershader3d is listed before clothing3d, which clothing3d checks with `ahead`.
import type { Plugins } from '#engine/browser.ts'
import type { Looks } from '#plugins/clothing3d/clothing3d.plugin.ts'

export function looks(plugins: Plugins): Looks {
  const s = plugins.supershader3d
  return {
    idOf: (name: string) => s.idOf(name),
    callOf: (name: string) => s.callOf(name),
    material: call => s.material(call),
  }
}
