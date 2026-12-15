// anim's mod for shadow3d. A scene with `world.shadow3d.mods: { hero: 'anim' }` gives shadow3d's hero part the body anim
// draws for the seat's own `player` row.
//
// `hero(plugins)` is anim's `model` of the seat's own `player` row (`possessed`): the root of its body as anim posed it
// this frame (its props, which anim adds to the scene apart from the body, are not under it, and cast in the near
// part); undefined while the seat has no player row or anim has not built its body. A browser mod: shadow3d asks it
// in its `afterTick`, after anim's `tick` has posed the body, so the scene lists anim before shadow3d.
import type { Object3D } from 'three'
import type { Plugins } from '#engine/browser.ts'
import { possessed } from '#plugins/player/player.plugin.ts'

export const hero = (plugins: Plugins): Object3D | undefined => {
  const me = possessed(plugins.wire.rows)
  return me && plugins.anim.model(me.id)
}
