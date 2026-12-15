// guns3d's mod for ik3d (`addons/scenemanager`'s mods), the page's. A scene with `world.ik3d.mods: { limbs: 'guns3d' }`
// has every holder's arms reach its hands' places this frame.
//
// `limbs(plugins, row)` is the holder's arms as guns3d placed its hands in its tick (`guns3d.plugin.ts`, `limbs`):
// each a Mixamo arm, `[LeftArm, LeftForeArm, LeftHand]` or `[RightArm, RightForeArm, RightHand]`, its pole the
// holder's in the sheet, its target the hand's place. Empty for a row that holds no gun drawn, or lies limp. guns3d is
// listed before ik3d, which asks it `ahead`.
import type { Plugins } from '#engine/browser.ts'
import type { Row } from '#engine/engine.ts'
import type { Limb } from './guns3d.plugin.ts'

export function limbs(plugins: Plugins, row: Row): Limb[] {
  return plugins.guns3d.limbs(row.id)
}
