// animal3d's mod for kinematics3d (`addons/scenemanager`'s mods): the air and the water an animal flies and swims in, as
// targets. A scene with `world.kinematics3d.mods: { behaviors: [..., 'animal3d'] }` has kinematics3d move a flying or a
// swimming animal (`animalBody`, `animal3d.sim.ts`).
//
// `behaviors()` delivers two words, each with no shape of its own (`{ air: {} }`, `{ water: {} }`). Each place is the
// body's `pos` [x, y, z], and its ways are x, y and z, without end, so a want is [x, y, z] metres a second. Since every
// way of the body's velocity lies along the target, nothing of it leaves the target, and the place nearest a point is
// the point itself, so kinematics3d holds the body up wherever it is: it never falls.
//   air     step(pos, want, dt): pos + want·dt, its y kept at or over the land's height there (terrain3d's `heightAt`,
//           the water's surface where the land floods), so a bird flies over the pond and never into it.
//   water   step(pos, want, dt): pos + want·dt, its y kept between the bed (terrain3d's `rawAt`) and the surface less
//           the animal's `water.float` (its definition's), so an animal swims under the surface and never under the bed.
// Each `at` is the place, straight up, facing the body's `yaw`; `nearest` is the point handed; `ways` x, y and z.
import type { Row, W } from '#engine/engine.ts'
import type { Behavior, Place } from '#plugins/kinematics3d/kinematics3d.sim.ts'
import { heightAt, rawAt } from '#plugins/terrain3d/terrain3d.sim.ts'
import { animalOf } from './animal3d.sim.ts'

const WAYS = [
  { dir: [1, 0, 0], from: [0, 0, 0], lo: -Infinity, hi: Infinity },
  { dir: [0, 1, 0], from: [0, 0, 0], lo: -Infinity, hi: Infinity },
  { dir: [0, 0, 1], from: [0, 0, 0], lo: -Infinity, hi: Infinity },
]

// A word whose step moves the place by `want` and keeps its y between `lo` and `hi` there.
function free(lo: (w: W, me: Row, x: number, z: number) => number, hi: (w: W, me: Row, x: number, z: number) => number): Behavior {
  return {
    step(_shape, place, want, dt, me, w) {
      const [x, y, z] = place as number[]
      const nx = x + want[0] * dt, nz = z + want[2] * dt
      const ny = Math.min(hi(w, me, nx, nz), Math.max(lo(w, me, nx, nz), y + want[1] * dt))
      return [nx, ny, nz]
    },
    at: (_shape, place, me) => ({ at: place as number[], normal: [0, 1, 0], yaw: me.data.yaw }),
    nearest: (_shape, point): Place => point,
    ways: () => WAYS,
  }
}

const air = free((w, _me, x, z) => heightAt(w, x, z), () => Infinity)
const water = free((w, _me, x, z) => rawAt(w, x, z), (w, me, x, z) => Math.max(rawAt(w, x, z), heightAt(w, x, z) - animalOf(me, w).water.float))

export const behaviors = (): Record<string, Behavior> => ({ air, water })
