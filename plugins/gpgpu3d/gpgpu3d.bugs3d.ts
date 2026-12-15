// gpgpu3d's mod for bugs3d (`addons/scenemanager`'s mods), the page's. A scene with `world.bugs3d.mods: { solids:
// 'gpgpu3d' }`, and gpgpu3d listed before bugs3d, has every swarm member meet the things gpgpu3d holds, on the GPU: a
// flying member is kept clear of them, a walking one walks on them.
//
// `solids(plugins)` is asked once, when bugs3d makes its swarm passes: gpgpu3d's shader for `bugs3d`, its GLSL defining
// `gpLine`, `gpCount`, `gpThing` and `gpPushOf`, and the uniforms it reads, written by gpgpu3d each frame.
import type { Plugins } from '#engine/browser.ts'

export const solids = (plugins: Plugins) => {
  const { glsl, uniforms } = plugins.gpgpu3d.shader(plugins, 'bugs3d')
  return { glsl, uniforms }
}
