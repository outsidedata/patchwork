// shapes3d's mod for flight3d (`addons/scenemanager`'s mods): its updrafts. A scene with
// `world.flight3d.mods: { updrafts: 'shapes3d' }` has every shape of a kind whose `data` gives
// `flight3d: { rise }` be air that rises at `rise` m/s.
//
// `updrafts(w, at)` is how fast the air rises at a point [x, y, z], m/s: the `rise` of each such shape that
// holds it, added up, 0 where none does. A shape holds a point over its footprint and from its underside up
// to its top.
import type { W } from '#engine/engine.ts'
import { shapes, words } from './shapes3d.sim.ts'

export function updrafts(w: W, [x, y, z]: number[]): number {
  let rise = 0
  for (const p of shapes(w)) {
    const air = p.k.data?.flight3d as { rise: number } | undefined
    if (!air) continue
    const shape = p.shape[p.word], { top, base } = words[p.word]
    if (y >= base!(shape) && y <= (top(shape, x, z) ?? -Infinity)) rise += air.rise
  }
  return rise
}
