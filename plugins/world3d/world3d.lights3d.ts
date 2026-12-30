// world3d's mod for lights3d. A scene with `world.lights3d.mods: { still: [..., 'world3d'] }` (world3d gives it to every
// place whose world file gives lights3d, `world3d.scene.json`) has each lamp's kept shadow drawn again where the place
// has changed since it was drawn.
//
// `still(plugins)` is world3d's `stirred()`: this frame's spheres of the world, one round each thing newly drawn (a room
// or an area come into reach), round each moving part of a door or any other interactive thing on its way, and one of no
// end when the place is built. A browser mod, asked as render3d draws the scene, after world3d has chosen what it draws.
import type { Sphere } from 'three'
import type { Plugins } from '#engine/browser.ts'

export const still = (plugins: Plugins): Sphere[] => plugins.world3d.stirred()
