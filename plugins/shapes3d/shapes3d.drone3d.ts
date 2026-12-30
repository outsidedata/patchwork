// shapes3d's mod for drone3d (`addons/scenemanager`'s mods). A scene with `world.drone3d.mods: { meets:
// ['shapes3d'] }` has its drones hit shapes3d's shapes.
//
// `meets(w, from, dir, far, radius)` is where a ball moved along the line first touches a box, a cylinder, a
// plane or a hyperplane, `t` metres along, and the `normal` of the side it touched: each shape taken `radius`
// wider, as chasecamera3d's ball meets it (`shapes3d.chasecamera3d.ts`). Only the shapes in the squares the
// line crosses are asked (`kept`, `world.shapes3d.drop.drone3d`). A ball already inside a shape stands at 0,
// turned back the way it came.
import type { Meet } from '#plugins/drone3d/drone3d.sim.ts'
import { balls } from './shapes3d.chasecamera3d.ts'
import { across, kept } from './shapes3d.sim.ts'

export const meets: Meet = (w, from, dir, far, radius) => {
  const k = kept(w, 'drone3d')
  let first: ReturnType<Meet>
  for (const n of across(k, from, dir, far, radius)) {
    const { word, shape } = k.placed[n]
    const ahead = balls[word](shape[word], from, dir, Infinity, radius)
    if (!ahead) continue
    // Met behind as well as ahead, the ball is inside: the side behind is the one it came in by.
    const behind = balls[word](shape[word], from, dir.map(c => -c), Infinity, radius)
    const hit = behind ? { t: 0, normal: behind.normal.map(c => -c) } : ahead
    if (hit.t <= (first ? first.t : far)) first = hit
  }
  return first
}
