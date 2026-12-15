// world3d's mod for shadow3d. A scene with `world.shadow3d.mods: { room: 'world3d', still: [..., 'world3d'] }` lights
// the room the camera stands in by the sky's light let in through its windows and outside doors (shadow3d's room
// part), and draws shadow3d's far part again each time what the place draws changes.
//
// `room(plugins)` is world3d's `letIn`: while the camera stands in a room with `outside`, `{ centre, size, turn, shape,
// reach, colour }`, the room's shape, the world file's `sunbeam.reach` and the sky's key light's colour times its
// strength; undefined anywhere else, or before the sky has drawn. `still(plugins)` is world3d's `still()`, up when the
// place is built and each time what it draws changes (the rooms drawn, the areas kept). Browser mods: shadow3d asks
// them in its `afterTick`, after world3d's has chosen what it draws, so the scene lists world3d before shadow3d.
import type { Plugins } from '#engine/browser.ts'
import type { LetIn } from './world3d.plugin.ts'

export const room = (plugins: Plugins): LetIn | undefined => plugins.world3d.letIn(plugins)
export const still = (plugins: Plugins): number => plugins.world3d.still()
