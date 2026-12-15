// animal3d's rules handed to a scene's sim (`world.scenemanager.mods.kinds` holding `animal3d`): `animal`, npc3d's NPC
// on walker's body lying along the land, under whatever kind `world.scenemanager.kinds` names for it, as world3d's
// animals (`addons/scenemanager`, `kinded`).
import { animal } from './animal3d.sim.ts'

export const kinds = () => ({ animal })
