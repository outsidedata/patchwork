// chasecamera3d's mod for spell3d (`world.spell3d.mods.aim: 'chasecamera3d'`), the server's: a spell is aimed at what stands in
// the middle of its player's screen. `aim(w, me)` is the line the row's camera looks along (`chasecamera3d.archer3d.ts`'s `eye`).
import type { Row, W } from '#engine/engine.ts'
import type { Aim } from '#plugins/spell3d/spell3d.sim.ts'
import { eye } from './chasecamera3d.archer3d.ts'

export const aim = (w: W, me: Row): Aim => eye(w, me)
