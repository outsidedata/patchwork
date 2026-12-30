// The land as this page has it, for what stands on it: terrain3d's browser half's `ground` with its `height` the
// firm ground, the land's height less the soft ground's depth (`terrain3d.sim.ts`, Soft ground), so what stands,
// lies or is parked there is in the snow, never on it. On a land with no soft layer it is `ground` itself.
import type { Plugins } from '#engine/browser.ts'
import type { Ground } from './terrain3d.plugin.ts'

const firms = new WeakMap<Ground, Ground>()

export function firm(plugins: Plugins): Ground | undefined {
  const ground = plugins.terrain3d.ground as Ground | undefined
  if (!ground?.softens?.()) return ground
  let f = firms.get(ground)
  if (!f) firms.set(ground, (f = { ...ground, height: (x, z) => ground.height(x, z) - ground.soft(x, z).depth }))
  return f
}
