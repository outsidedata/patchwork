// guns3d's mod for ik3d (`addons/scenemanager`'s mods), the page's. A scene with `world.ik3d.mods: { limbs: 'guns3d' }`
// has every holder's arms reach its hands' places this frame.
//
// `limbs(plugins, row)` is the holder's arms as guns3d placed its hands in its tick (`guns3d.plugin.ts`, `limbs`):
// each a Mixamo arm, `[LeftArm, LeftForeArm, LeftHand]` or `[RightArm, RightForeArm, RightHand]`, its pole the
// holder's in the sheet, its target the hand's place. Empty for a row that holds no gun drawn, or lies limp. guns3d is
// listed before ik3d, which asks it `ahead`.
//
// `body(plugins, row)`, for a scene whose holders' plugin hands ik3d no body of its own (motion3d's):
// `world.ik3d.mods: { body: 'guns3d' }`. It is the body guns3d's own `holder` mod hands for a row that holds a gun,
// `{ kind, root, props: [], limp }`, no prop hung on it; undefined for a row that holds none, and while the holder
// has no model. A scene that names no `world.guns3d.mods.holder` throws.
import type { Plugins } from '#engine/browser.ts'
import type { Row } from '#engine/engine.ts'
import { mod } from '#addons/scenemanager/scenemanager.addon.ts'
import type { Body } from '#plugins/ik3d/ik3d.plugin.ts'
import type { HolderMod, Limb } from './guns3d.plugin.ts'

export function limbs(plugins: Plugins, row: Row): Limb[] {
  return plugins.guns3d.limbs(row.id)
}

export function body(plugins: Plugins, row: Row): Body | undefined {
  const g = row.data.gun
  if (!g || typeof g.name !== 'string') return undefined
  const holder = mod<HolderMod>(plugins.wire.scene.world!, 'guns3d', 'holder')
  if (!holder) throw new Error("guns3d hands ik3d the bodies its holder mod hands it, and the scene names no world.guns3d.mods.holder")
  const b = holder(plugins, row)
  return b && { kind: b.kind, root: b.root, props: [], limp: b.limp }
}
