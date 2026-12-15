// world3d's mod for shapes3d (`addons/scenemanager`'s mods), the server's. A scene with
// `world.shapes3d.mods: { shapes: ['world3d'], carry: ['world3d'] }` has shapes3d hold the place's shapes: what a body
// walks on and bumps into, as pro-ng's `shapes.py` wrote them from the same numbers each solid is cut from, a shape a
// bone carries moved as its interactive thing's clip moves the bone.
//   shapes  `(world) → names`: the catalogue entry of the place's shapes file (`world3d.sim.ts`, the parts), one name.
//   carry   `(w) → { count, at(bone) }`: `count` the `world3d` row's `stirred`, which goes up each step an interactive
//           thing moves; `at(bone)` where the bone stands now from its thing's state and clip time on the row
//           (`world3d.interactions.ts`, `poseOf`), undefined where it is at rest or no interactive thing has it.
import type { W } from '#engine/engine.ts'
import type { Carry } from '#plugins/shapes3d/shapes3d.sim.ts'
import { entry, interactionsOf } from './world3d.sim.ts'
import { poseOf, type Interactive } from './world3d.interactions.ts'

export const shapes = (world: Record<string, any>): string[] => [entry(world, 'shapes3d')]

// each bone of an interactive thing, by its joint node: its thing's whole name and the thing, found once per file
const bonesOf = new WeakMap<object, Map<string, [string, Interactive]>>()

const STILL: Carry = { count: 0, at: () => undefined }

export function carry(w: W): Carry {
  const file = interactionsOf(w)
  const row = w.all('world3d')[0]
  if (!row?.data.things) return STILL
  let bones = bonesOf.get(file)
  if (!bones) {
    bones = new Map()
    for (const [name, thing] of Object.entries(file.things)) for (const node of Object.keys(thing.bones)) bones.set(node, [name, thing])
    bonesOf.set(file, bones)
  }
  const things = row.data.things as Record<string, { state: string; t: number }>
  return {
    count: row.data.stirred as number,
    at(bone) {
      const found = bones!.get(bone)
      if (!found) return undefined
      const pose = poseOf(found[1], things[found[0]])[bone]
      return pose.turn === 0 && pose.slide.every(v => v === 0) ? undefined : pose
    },
  }
}
