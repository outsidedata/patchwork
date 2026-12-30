// terrain3d's mod for imprint3d (`addons/scenemanager`'s mods), the page's: the land the prints are pressed in.
//
// `world.imprint3d.mods: { land: 'terrain3d' }`, and imprint3d with terrain3d listed before it:
//   land(plugins)  the land as this page has it, undefined until it has one: `height`, the top of the ground, which is
//                  what is drawn; `soft`, how much soft ground lies under it, and `softens`, whether any does
//                  (`terrain3d.sim.ts`, Soft ground); `cell`, the finest ring's cell.
import type { Plugins } from '#engine/browser.ts'
import type { Land } from '#plugins/imprint3d/imprint3d.sim.ts'
import { layoutOf } from './terrain3d.rings.ts'

export function land(plugins: Plugins): Land | undefined {
  const ground = plugins.terrain3d?.ground
  if (!ground) return undefined
  const { rings } = plugins.wire.scene.world!.terrain3d
  return { height: ground.height, soft: ground.soft, softens: ground.softens(), cell: layoutOf(rings).c0 }
}
