// world3d's mod for motion3d (`addons/scenemanager`'s mods), the server's: a place's spaces and its boxes' sides. A
// place whose bake wrote a thing into its spaces file holds `spaces` (`world3d.bake.ts`, `held`), and world3d lays
// `world3d.scene.json`'s `spaces` block under a scene of it, `world.motion3d.mods: { spaces: ['world3d'], faces:
// ['world3d'] }`, joined after the scene's own (a scene's rows' spaces are shapes3d's: `spaces: ['shapes3d']`).
//   spaces  `(w, at) → Space[]`: one space for each thing of the place's spaces file (`world3d.sim.ts`, the parts),
//           its id `world3d:<whole name>`, its shape and points those of its kind's file in pro-ng, standing where the
//           thing's zero stands, `pos` and `yaw`, worked out as shapes3d works out a row's (`spaceOf`).
//   faces   `(w, at, r) → Face[]`: the upright sides of every box of the place's shapes file, each shape's id
//           `world3d:<n>` by its place in the file, as shapes3d hands a solid box row's (`boxFaces`).
import type { W } from '#engine/engine.ts'
import { json } from '#plugins/loader/loader.sim.ts'
import type { Face, Space } from '#plugins/motion3d/motion3d.sim.ts'
import type { Kind } from '#plugins/shapes3d/shapes3d.sim.ts'
import { boxFaces, spaceOf } from '#plugins/shapes3d/shapes3d.motion3d.ts'
import { entry } from './world3d.sim.ts'

// A thing of the place's spaces file: its kind's space and where its zero stands.
export type Spaced = Kind & { kind: string; space: string; pos: number[]; yaw: number }
export type Spaces = { things: Record<string, Spaced> }
type Shapes = { kinds: Record<string, Kind>; shapes: { kind: string; pos: number[]; yaw: number; bone?: string }[] }

export const spacesOf = (w: W): Spaces => json(w, entry(w.world, 'spaces'))

export function spaces(w: W, at: number[]): Space[] {
  return Object.entries(spacesOf(w).things).map(([name, t]) =>
    spaceOf(t.kind, t, { data: { pos: t.pos, yaw: t.yaw } }, `world3d:${name}`, at))
}

export function faces(w: W, at: number[], r: number): Face[] {
  const file: Shapes = json(w, entry(w.world, 'shapes3d'))
  return file.shapes.flatMap((s, i) => {
    const k = file.kinds[s.kind]
    return k.shape.box ? boxFaces(k, { data: { pos: s.pos, yaw: s.yaw } }, `world3d:${i}`, at, r) : []
  })
}
