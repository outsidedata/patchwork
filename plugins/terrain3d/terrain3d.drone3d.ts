// terrain3d's mod for drone3d (`addons/scenemanager`'s mods). A scene with `world.drone3d.mods: { meets:
// ['terrain3d'] }` has its drones hit the land.
//
// `meets(w, from, dir, far, radius)` is where a ball moved along the line first touches the land, `t` metres
// along, and the land's `normal` there. The line is walked a radius at a time and the touch found by halving
// between the last place clear and the first not, the ball's underside against `heightAt`, so where the
// field floods the water's surface is what it hits. A ball already touching stands at 0 while it heads into
// the land, and is let go when it heads out.
import type { Meet } from '#plugins/drone3d/drone3d.sim.ts'
import { heightAt, normalAt } from './terrain3d.sim.ts'

const HALVINGS = 24

export const meets: Meet = (w, from, dir, far, radius) => {
  const at = (t: number) => [from[0] + dir[0] * t, from[1] + dir[1] * t, from[2] + dir[2] * t]
  const clear = (t: number) => {
    const [x, y, z] = at(t)
    return y - radius >= heightAt(w, x, z)
  }
  const touch = (t: number) => {
    const [x, , z] = at(t)
    return { t, normal: normalAt(w, x, z, radius) as number[] }
  }
  if (!clear(0)) {
    const hit = touch(0), { normal: n } = hit
    return dir[0] * n[0] + dir[1] * n[1] + dir[2] * n[2] < 0 ? hit : undefined
  }
  for (let was = 0; was < far; was += radius) {
    let high = Math.min(was + radius, far)
    if (clear(high)) continue
    let low = was
    for (let i = 0; i < HALVINGS; i++) {
      const mid = (low + high) / 2
      if (clear(mid)) low = mid
      else high = mid
    }
    return touch(low)
  }
  return undefined
}
