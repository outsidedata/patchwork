// skydome3d's mod for shadow3d. A scene with `world.shadow3d.mods: { sun: 'skydome3d' }` lays the hero
// shadow along the sky's key light.
//
// `sun(plugins)` is skydome3d's `key()`: the key light, the three.js DirectionalLight shining from the
// sun, the moon or `aim`, with its shadow box; undefined until the sky has drawn its first frame. A browser
// mod: shadow3d asks it in its `afterTick`, after skydome3d has turned the light, so the scene lists
// skydome3d before shadow3d.
import type { DirectionalLight } from 'three'
import type { Plugins } from '#engine/browser.ts'

export const sun = (plugins: Plugins): DirectionalLight | undefined => plugins.skydome3d.key()
