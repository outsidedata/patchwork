// tanks3d's mod for guns3d (`addons/scenemanager`'s mods): a tracked vehicle's gun fired as a gun of guns3d's second
// path, on its turret's mount. The vehicle's `gun` (`world.tanks3d.vehicles.<v>.gun`, `{ at, muzzle }`) names the row's
// field the gun is carried at and the muzzle in the kit's frame.
//   behaviors()       the server's, named in `world.guns3d.mods.behaviors`; delivers:
//     barrel  aim: `{}`: the round goes from the muzzle along the bore as the row stands, its hull, turret and gun
//             (`muzzle`, `tanks3d.sim.ts`).
//   mount(plugins, row)   the page's, named as `world.guns3d.mods.mount`: the row's gun at its `at` and the gun's muzzle
//             as tanks3d draws it (`tanks3d.plugin.ts`), an object named `muzzle` whose −z is the bore's way, so
//             guns3d's look words throw their effects from the drawn muzzle. None for a row tanks3d does not draw.
import type { Plugins } from '#engine/browser.ts'
import type { Row } from '#engine/engine.ts'
import type { Behavior, Ctx } from '#plugins/guns3d/guns3d.sim.ts'
import { muzzle } from './tanks3d.sim.ts'

const barrel: Behavior = {
  line: (c: Ctx) => muzzle(c.me, c.w),
}

export const behaviors = () => ({ barrel })

export function mount(plugins: Plugins, row: Row): { at: string; object: any }[] {
  if (!plugins.tanks3d) throw new Error('tanks3d hands guns3d the mounts of its vehicles\' guns, and the scene does not list tanks3d')
  const object = plugins.tanks3d.muzzle(row.id)
  if (!object) return []
  return [{ at: plugins.wire.scene.world!.tanks3d.vehicles[row.data.vehicle].gun.at, object }]
}
