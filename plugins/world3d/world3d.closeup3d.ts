// world3d's mod for closeup3d (`plugins/closeup3d/closeup3d.sim.ts`, Words). A scene that names it in
// `world.closeup3d.mods.behaviors: ['world3d']` has one word more for its offers:
//   landmark  `[<landmark>, ...]`: the rows an offer is are the place's people (the rows of `world.world3d.people`)
//             whose chains take in any of the landmarks named, by the crowd file's whole name ("tavern_bar"), so a
//             person is the same one wherever along its chain it has gone.
import type { Row, W } from '#engine/engine.ts'
import type { Behavior } from '../closeup3d/closeup3d.sim.ts'

export const behaviors = (): Record<string, Behavior> => ({
  landmark: {
    rows(names: string[], w: W): Row[] {
      const kind = w.world.world3d?.people
      if (!kind) return []
      return w.all(kind).filter(r => (r.data.chains as string[][]).some(c => c.some(l => names.includes(l))))
    },
  },
})
