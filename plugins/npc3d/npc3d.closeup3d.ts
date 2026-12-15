// npc3d's mod for closeup3d (`plugins/closeup3d/closeup3d.sim.ts`, Words). A scene that names it in
// `world.closeup3d.mods.behaviors: ['npc3d']` has one word more for its offers:
//   npc  `{ attend, leave, face }`: the offer's rows are NPCs. Each stands where its body stands now and faces the way
//        it faces (its body's `where` and `facing`). Used, it starts the key `attend` of its definition's behaviors at
//        once (npc3d's `force`), and, with `face` true, turns to face the seat using it; the use over, it starts the
//        key `leave`. A key the definition does not give throws, as npc3d's `force` does.
import type { Row, W } from '#engine/engine.ts'
import { def } from '#plugins/loader/loader.sim.ts'
import type { Behavior } from '../closeup3d/closeup3d.sim.ts'
import { bodyOf, now, toward } from './npc3d.sim.ts'

type Npc = { attend: string; leave: string; face: boolean }

const bodyFor = (row: Row, w: W) => bodyOf(w.world, row.kind, def(w, row.kind))

export const behaviors = (): Record<string, Behavior> => ({
  npc: {
    place(row: Row, w: W) {
      const time = now(w)
      const body = bodyFor(row, w)
      return { at: body.where(row, time), yaw: body.facing(row, time) }
    },
    open(row: Row, w: W, n: Npc, by: Row) {
      w.call(row, 'force', -1, n.attend)
      if (!n.face) return
      const time = now(w)
      const body = bodyFor(row, w)
      const at = body.where(row, time), to = by.data.pos as number[]
      body.face(row, time, toward(at[0], at[2], to[0], to[2]))
    },
    close(row: Row, w: W, n: Npc) {
      w.call(row, 'force', -1, n.leave)
    },
  },
})
