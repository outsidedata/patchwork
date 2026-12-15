// npc3d's rules handed to a scene's sim (`world.scenemanager.mods.kinds` holding `npc3d`): `npc`, an NPC of npc3d,
// under whatever kind `world.scenemanager.kinds` names for it, as world3d's people, and `npc3d`, its own row's
// (`addons/scenemanager`, `kinded`).
import { npc, npc3d } from './npc3d.sim.ts'

export const kinds = () => ({ npc, npc3d })
