// melee3d's mod for fight3d (`addons/scenemanager`'s Mods): `swing`, a striker's swing swept through every body
// melee3d knows (melee3d's `swing`, its header), so fight3d lands a blow on what each swing meets. A scene names it in
// `world.fight3d.mods.swing: 'melee3d'`, and gives `world.melee3d` the kinds and limbs it sweeps.
import type { Swing } from '#plugins/fight3d/fight3d.sim.ts'
import { swing as sweep } from './melee3d.sim.ts'

export const swing: Swing = (w, me, dt) => sweep(w, me, dt)
