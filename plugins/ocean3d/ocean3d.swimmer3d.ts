// ocean3d's mod for swimmer3d (`addons/scenemanager`'s mods). A scene with
// `world.swimmer3d.mods: { surface: 'ocean3d' }` has swimmer3d's bodies float on the sea ocean3d draws, its
// swell and all.
//
// `surface(w, x, z, span, depth)` is `floatAt` over a `span` square at (x, z): `{ y, normal }`, the mean
// height of the drawn surface at the square's four corners and the plane through them, the sea shoaled over
// water `depth(x, z)` deep, which swimmer3d hands from its own `depth` mod. Every seat draws the sea from the
// same `ocean3d` row, so a body floats on the crest every seat sees.
import type { W } from '#engine/engine.ts'
import { floatAt } from './ocean3d.sim.ts'

export const surface = (w: W, x: number, z: number, span: number, depth: (x: number, z: number) => number): { y: number; normal: number[] } =>
  floatAt(w, x, z, span, { depth })
