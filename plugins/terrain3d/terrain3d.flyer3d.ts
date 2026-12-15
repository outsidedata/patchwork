// terrain3d's mod for flyer3d (`addons/scenemanager`'s mods). A scene with
// `world.flyer3d.mods: { height: 'terrain3d' }` gives flyer3d's `airOf` this `height`.
//
// `height(w, x, z)` is the height a flying body holds its clearance over and settles on under a world
// x, z: terrain3d's heightAt, the water's surface where the field floods, so a bird flies over a pond at
// the pond's surface and lands on it, never on the bed below.
import type { W } from '#engine/engine.ts'
import { heightAt } from './terrain3d.sim.ts'

export const height = (w: W, x: number, z: number): number => heightAt(w, x, z)
