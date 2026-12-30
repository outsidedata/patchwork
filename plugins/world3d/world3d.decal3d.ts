// world3d's mod for decal3d (`addons/scenemanager`'s mods), the page's. A scene with `world.decal3d.mods: { sources:
// ['world3d'] }` presses every picture the place's kit things hang (its `pictures` part, `world3d.sim.ts`) onto what
// stands behind it, each a standing mark of decal3d's (`world3d.marks()`, `world3d.plugin.ts`, The pictures). world3d's
// `decals` block (`world3d.scene.json`) gives a scene of a place that hangs any its decal3d.
import type { Plugins } from '#engine/browser.ts'
import type { Sources } from '#plugins/decal3d/decal3d.plugin.ts'

export const sources: Sources = (plugins: Plugins) => plugins.world3d.marks()
