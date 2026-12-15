// cut, a job word (`plants3d.words.ts`): given at a stem piece, it takes away everything on that piece's axis from the
// next stem piece past it on, the branches off it with it, and leaves the plant's stump there, which its rules can see
// and answer to. So a cut is made above the node at the top of the piece it is given at, keeping what that node carries.
// What it takes away is the piece a cutting is. A piece with no stem piece past it on its axis takes no cut. It has no
// numbers.
import { axisEnd, kindOf, make, read } from '../plants3d.rules.ts'
import type { Job } from '../plants3d.words.ts'

export const cut: Job = {
  at: 'stem',
  on: (str, at, next, plant) => {
    for (let j = next[at]; j >= 0; j = next[j]) if (kindOf(plant, str[j].s) === 'stem') return j
    return -1
  },
  does: (str, _at, on, _next, plant, _n, ids) => [...str.slice(0, on), ...make(read(plant.stump), undefined, undefined, ids), ...str.slice(axisEnd(str, on))],
  piece: (str, on) => str.slice(on, axisEnd(str, on)),
}
