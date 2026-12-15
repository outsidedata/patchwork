// anim's mod for rpg3d (`world.rpg3d.mods.play`, `rigBody`: 'anim'): a mob's clip played on its row, and the rig and
// body name of a kind, which rpg3d's `lands` reads a blow's frame off.
import { bodyName, numbersOf, play as ownPlay, rigOf, type Rig } from './anim.sim.ts'
import type { W } from '#engine/engine.ts'

export const play = ownPlay
export const rigBody = (w: W, kind: string): { rig: Rig; body: string } => ({ rig: rigOf(w, kind), body: bodyName(numbersOf(w).kinds[kind]) })
