// motion3d's mod for rpg3d (`world.rpg3d.mods.press`, `drive`, `activityOf`, `motionOf`, `clipOf`, `playKind`,
// `rigOf`: 'motion3d'): the hero's moves pressed and driven, and what its body plays.
import { press as ownPress, drive as ownDrive, activityOf as ownActivityOf, motionOf as ownMotionOf } from './motion3d.sim.ts'
import { clipOf as ownClipOf, playKind as ownPlayKind, rigOf as ownRigOf } from './motion3d.play.ts'

export const press = ownPress
export const drive = ownDrive
export const activityOf = ownActivityOf
export const motionOf = ownMotionOf
export const clipOf = ownClipOf
export const playKind = ownPlayKind
export const rigOf = ownRigOf
