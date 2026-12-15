// terrain3d's mod for chasecamera3d (`addons/scenemanager`'s mods), the page's. A scene with `world.chasecamera3d.mods:
// { reach: ['terrain3d'] }` keeps chasecamera3d's eye off the land, as this page has it.
//
// `reach(plugins, from, dir, far, k)` is how far along the unit `dir` from `from`, within `far`, a ball of `k.radius`
// metres goes before it touches the ground: its middle is kept `k.radius` over `ground.raw`, the ground itself, so a
// camera under the sea's surface is stopped by the seabed and not by the water. The ground has no closed form for a line,
// so it is stepped `k.step` metres at a time, and between the last step clear and the first not, halved 24 times. A
// start already touching the ground is 0. Where the ground is erased (`raw` is `ERASED`, −1e9) nothing is in the way, and
// until terrain3d's field has loaded (`ground` is undefined) nothing is, and the answer is `far`. A hill that rises and
// falls again between two steps is missed, so `step` is under the narrowest rise the camera must not cut through.
import type { Plugins } from '#engine/browser.ts'
import type { Ball } from '#plugins/chasecamera3d/chasecamera3d.plugin.ts'

const HALVINGS = 24

export function reach(plugins: Plugins, from: number[], dir: number[], far: number, k: Ball): number {
  const ground = plugins.terrain3d.ground
  if (!ground) return far
  const clear = (t: number) => from[1] + dir[1] * t - k.radius >= ground.raw(from[0] + dir[0] * t, from[2] + dir[2] * t)
  if (!clear(0)) return 0
  let was = 0
  for (let t = Math.min(k.step, far); ; t = Math.min(t + k.step, far)) {
    if (!clear(t)) {
      let low = was, high = t
      for (let i = 0; i < HALVINGS; i++) {
        const mid = (low + high) / 2
        if (clear(mid)) low = mid
        else high = mid
      }
      return low
    }
    if (t >= far) return far
    was = t
  }
}
