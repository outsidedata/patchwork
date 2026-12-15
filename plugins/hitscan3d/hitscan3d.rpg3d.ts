// hitscan3d's mod for rpg3d (`world.rpg3d.mods.strike` and `hittable`: 'hitscan3d'): a blow's body struck, and every
// body a blow may strike now.
import { strike as ownStrike, hittable as ownHittable } from './hitscan3d.sim.ts'

export const strike = ownStrike
export const hittable = ownHittable
