// particle3d's mod for fight3d (`addons/scenemanager`'s Mods): `blood`, an effect of particle3d's emitted where a
// blow meets a body, thrown along the way the strike moved and falling to the `floor` under it (particle3d's
// `emit`). A scene names it in `world.fight3d.mods.blood: 'particle3d'`, and the struck kind's entry names the effect
// (`world.fight3d.kinds.<kind>.blood`), one of `world.particle3d.effects`.
import type { Blood } from '#plugins/fight3d/fight3d.sim.ts'
import { emit } from './particle3d.sim.ts'

export const blood: Blood = (w, effect, at, spawn) => {
  emit(w, effect, at, spawn)
}
