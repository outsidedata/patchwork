// fight3d's mod for rpg3d (`world.rpg3d.mods.swung`, `wound`, `freeze`, `shoved`, `settle`: 'fight3d'): an ability delivered by
// `touch` landed by what the body's swing meets, and the body it lands on frozen, shoved, bent and knocked down. The
// scene gives `world.fight3d` an entry for the `player` kind and for every kind of mob it places.
import { freeze as ownFreeze, settle as ownSettle, shoved as ownShoved, strike as ownStrike, wound as ownWound } from './fight3d.sim.ts'

export const swung = ownStrike
export const wound = ownWound
export const freeze = ownFreeze
export const shoved = ownShoved
export const settle = ownSettle
