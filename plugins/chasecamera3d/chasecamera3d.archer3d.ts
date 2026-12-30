// chasecamera3d's mod for archer3d (`addons/scenemanager`'s mods), the server's. A scene with `world.archer3d.mods: {
// eye: 'chasecamera3d' }` has an archer shoot at what stands in the middle of its player's screen.
//
// `eye(w, me)` is the line chasecamera3d's camera looks along, `{ from, dir }`, worked out from the row's own fields as
// `chasecamera3d.plugin.ts` places it: the pivot is `pos` raised by `lift` and moved `side` metres right of the way `yaw`
// looks, (−cos yaw, 0, sin yaw); the eye is the pivot plus `dist` times (−sin yaw·cos pitch, sin pitch,
// −cos yaw·cos pitch); the way is from the eye to the pivot.
import type { Row, W } from '#engine/engine.ts'
import * as math from '#plugins/math/math.sim.ts'
import type { Line } from '#plugins/archer3d/archer3d.sim.ts'

export function eye(_w: W, me: Row): Line {
  const { pos, lift, look } = me.data
  const side = look.side ?? 0
  const sy = math.sin(look.yaw), cy = math.cos(look.yaw), sp = math.sin(look.pitch), cp = math.cos(look.pitch)
  const dir = [sy * cp, -sp, cy * cp]
  const pivot = [pos[0] - cy * side, pos[1] + lift, pos[2] + sy * side]
  return { from: pivot.map((v, i) => v - dir[i] * look.dist), dir }
}
