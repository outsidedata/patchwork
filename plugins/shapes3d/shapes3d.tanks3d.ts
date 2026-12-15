// shapes3d's mod for tanks3d (`addons/scenemanager`'s mods). A scene with `world.tanks3d.mods: { ground: 'shapes3d',
// behaviors: 'shapes3d' }` has tanks3d's vehicles drive on shapes3d's shapes and the land under them.
//
// `ground(w, feet, k)` is the ground walker's bodies walk on (`shapes3d.walker.ts`): the top of the highest shape no
// more than `k.step` over the tracks, or the land under it (`world.shapes3d.mods.height`, terrain3d's), and the shapes
// standing in the way as its `solids`.
// `behaviors()` delivers each solid's outline on the ground: a `box` its four corners (`corners`), a `cylinder` its
// middle, `radius` round.
import type { Behavior } from '#plugins/walker/walker.sim.ts'
import { corners, type Box, type Cylinder } from './shapes3d.sim.ts'

export { ground } from './shapes3d.walker.ts'

export const behaviors = (): Record<string, Behavior> => ({
  box: (b: Box) => ({ points: corners(b), round: 0 }),
  cylinder: (c: Cylinder) => ({ points: [[c.pos[0], c.pos[2]]], round: c.radius }),
})
