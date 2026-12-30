// terrain3d's mod for swimmer3d (`addons/scenemanager`'s mods). A scene with
// `world.swimmer3d.mods: { bed: 'terrain3d', depth: 'terrain3d' }` has swimmer3d's bodies swim in terrain3d's
// flooded water, over its bed.
//
// `bed(w, x, z)` is the bed a swimming body keeps its clearance over and lies on where the water is
// shallow: `firmAt`, the land under the water. `depth(w, x, z)` is `depthAt`, the still water over it, 0 on
// dry land and on a land with no flood, which swimmer3d's `move` swims once it is deeper than a body's wade
// and shoals the surface's swell by.
import type { W } from '#engine/engine.ts'
import { depthAt, firmAt } from './terrain3d.sim.ts'

export const bed = (w: W, x: number, z: number): number => firmAt(w, x, z)
export const depth = (w: W, x: number, z: number): number => depthAt(w, x, z)
