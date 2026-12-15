// terrain3d's mod for shadow3d. A scene with `world.shadow3d.mods.still` holding `terrain3d` draws shadow3d's far part
// again each time the ground changes.
//
// `still(plugins)` is terrain3d's `made()`: how many times the rings on the scene have changed, each swap of built rings
// and the rings put on the scene. A browser mod: shadow3d asks it in its `afterTick`, after terrain3d has swapped this
// frame's rings in, so the scene lists terrain3d before shadow3d.
import type { Plugins } from '#engine/browser.ts'

export const still = (plugins: Plugins): number => plugins.terrain3d.made()
