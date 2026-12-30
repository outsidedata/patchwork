// hitscan3d's mod for spell3d (`world.spell3d.mods.bodies` and `strike`: 'hitscan3d'): every body a shot can meet now is one
// a spell can land on, and one it lands on has the same `hit` act called as one a shot meets.
import { hittable, strike as ownStrike } from './hitscan3d.sim.ts'

export const bodies = hittable
export const strike = ownStrike
