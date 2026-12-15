// bugs3d's rules handed to a scene's sim (`world.scenemanager.mods.kinds` holding `bugs3d`): `bug`, a bug bugs3d flies
// and draws, under whatever kind `world.scenemanager.kinds` names for it (`addons/scenemanager`, `kinded`).
import { bug } from './bugs3d.sim.ts'

export const kinds = () => ({ bug })
