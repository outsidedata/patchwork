// fight3d's mod for anim (`addons/scenemanager`'s Mods): `bends`, the turn each joint a blow jolted stands at as its
// spring brings it back (fight3d's `jolt` and `settle`, its row's `jolt`), so anim draws a struck body bent over
// whatever clip it plays, on the server (`posed`, where melee3d meets its limbs) and on the page alike. A scene names it
// in `world.anim.mods.bends: ['fight3d']`. A row that carries no `jolt` is bent nowhere.
import type { Bender } from '#plugins/anim/anim.sim.ts'
import { bends as jolted } from './fight3d.sim.ts'

export const bends: Bender = (_from, me) => jolted(me)
