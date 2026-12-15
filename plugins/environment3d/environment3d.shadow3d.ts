// environment3d's mod for shadow3d. A scene with `world.shadow3d.mods: { sun: 'environment3d' }` lays the
// hero shadow along environment3d's sun.
//
// `sun(plugins)` is environment3d's `sun()`: the sun's DirectionalLight, with its shadow when the prefab
// gives one; undefined with no `sun` or before its first tick builds it. A browser mod: shadow3d asks it in
// its `afterTick`, after environment3d has placed the sun's shadow box, so the scene lists environment3d
// before shadow3d.
import type { DirectionalLight } from 'three'
import type { Plugins } from '#engine/browser.ts'

export const sun = (plugins: Plugins): DirectionalLight | undefined => plugins.environment3d.sun()
