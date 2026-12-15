// walker's mod for fight3d (`addons/scenemanager`'s Mods): the word `walker`, a struck body walker moves. A scene
// names it in `world.fight3d.mods.behaviors: ['walker']`, and a kind of `world.fight3d.kinds` that gives `{ walker:
// {} }` is one; it has no numbers of its own (its kind's are `world.walker.kinds`).
//   carry  the shove: the body carried across walker's ground (walker's `carry`), so walls and slopes stop it.
//   seek   the walk home: `want` set toward the point at the kind's `seekSpeed` (walker's `seek`), and the body
//          turned the way it walks; true once it stands within the reach.
import type { Body } from '#plugins/fight3d/fight3d.sim.ts'
import { carry, groundOf, seek } from './walker.sim.ts'

const walker: Body = {
  carry(w, me, _n, move) {
    carry(me, w, move, groundOf(w))
  },
  seek(w, me, _n, at, within) {
    return seek(me, w, at, within, groundOf(w))
  },
}

export const behaviors = (): Record<string, Body> => ({ walker })
