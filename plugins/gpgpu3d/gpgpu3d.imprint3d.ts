// gpgpu3d's mod for imprint3d (`addons/scenemanager`'s mods), the page's. A scene with
// `world.imprint3d.mods: { pressed: 'gpgpu3d' }`, and gpgpu3d listed before imprint3d, has the soft ground
// pressed by the things gpgpu3d holds for it (`world.gpgpu3d.meets.imprint3d`, or every thing), each as
// imprint3d's behavior of its word says.
//
// `pressed(plugins)` is asked once: gpgpu3d's shader for imprint3d, whose `things()` are the things as they
// were last filled.
import type { Plugins } from '#engine/browser.ts'
import type { Pressed } from '#plugins/imprint3d/imprint3d.sim.ts'

export const pressed: Pressed = (plugins: Plugins) => plugins.gpgpu3d.shader(plugins, 'imprint3d')
