// guns3d's mod for rpg3d (`addons/scenemanager`'s mods), the server's. A scene whose classes file gives a class a `gun`
// (`plugins/rpg3d/rpg3d.classes.ts`) names guns3d in `world.rpg3d.mods` for each of these, and rpg3d's hero holds that
// gun by them (`rpg3d.hero.ts`, Guns). Each is guns3d's own function of that name, handed the hero's row
// (`guns3d.sim.ts`, What a rule calls):
//   arm(me, w)             the gun fresh in the hand, the first step it is held
//   run(me, w, dt)         one step of the gun
//   pull(me, held, seen)   the trigger held or let go
//   reload(me, w)          the feed's reload, as an act
//   carry(me, w, role)     the gun held in another carry
//   fed(me, w)             whether a round is there to fire
import { arm as ownArm, carry as ownCarry, fed as ownFed, pull as ownPull, reload as ownReload, run as ownRun } from './guns3d.sim.ts'

export const arm = ownArm
export const run = ownRun
export const pull = ownPull
export const reload = ownReload
export const carry = ownCarry
export const fed = ownFed
