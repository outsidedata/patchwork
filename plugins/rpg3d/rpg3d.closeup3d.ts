// rpg3d's mod for closeup3d (`plugins/closeup3d/closeup3d.sim.ts`, Words). A scene that names it in
// `world.closeup3d.mods.behaviors: ['rpg3d']` has one word more for its offers:
//   speaker  `{}`: the offer's rows are the speakers, every row of a kind the talk rules name (`rpg3d.talk.ts`). One
//            is on offer to a hero that lives, has picked its class, and has a rule of that speaker's answer its
//            `hello`. Used, the speaker is asked `hello`: the hero's `talking`. The use over, the hero's `talking`
//            and `serving` are null.
// The offer's `reach`, `ground`, `prompt` and `view` are closeup3d's; the hero (`rpg3d.hero.ts`) is its seat.
import type { Row, W } from '#engine/engine.ts'
import type { Behavior } from '../closeup3d/closeup3d.sim.ts'
import { answers, hello, speakers } from './rpg3d.talk.ts'

export const behaviors = (): Record<string, Behavior> => ({
  speaker: {
    rows: (_n, w: W): Row[] => speakers(w),
    offered: (row: Row, w: W, _n, by: Row) => !by.data.dead && by.data.class !== null && answers(w, by, row, 'hello'),
    open(row: Row, w: W, _n, by: Row) {
      hello(w, by, row)
    },
    close(_row: Row, _w: W, _n, by: Row) {
      by.data.talking = null
      by.data.serving = null
    },
  },
})
