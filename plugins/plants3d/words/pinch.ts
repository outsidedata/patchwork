// pinch, a job word (`plants3d.words.ts`): given at a stem piece, the first growing tip on its axis, that piece or one
// further along, becomes what the plant's growth word says that tip becomes pinched (`tips`), grown on from the tip:
// its expressions read the tip's numbers and the plant's time, and the first module of the tip's symbol in it is the
// tip grown on. A piece with no tip on its axis takes no pinch. It has no numbers.
import { make, read, scopeOf } from '../plants3d.rules.ts'
import type { Job } from '../plants3d.words.ts'

export const pinch: Job = {
  at: 'stem',
  on: (str, at, next, plant) => {
    for (let j = at; j >= 0; j = next[j]) if (str[j].s in plant.tips) return j
    return -1
  },
  does: (str, _at, on, next, plant, _n, ids, t) => {
    const tip = str[on]
    return [...str.slice(0, on), ...make(read(plant.tips[tip.s]), scopeOf(str, next, on, tip, t), tip, ids), ...str.slice(on + 1)]
  },
}
