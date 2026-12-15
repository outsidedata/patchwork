// gpgpu3d's mod for mlsmpm3d (`addons/scenemanager`'s mods), the page's. A scene with
// `world.mlsmpm3d.mods: { solids: 'gpgpu3d' }`, and gpgpu3d listed before mlsmpm3d, has its material meet the
// things gpgpu3d holds for it (`world.gpgpu3d.meets.mlsmpm3d`, or every thing), on the GPU.
//
// `solids(plugins)` is asked once, when mlsmpm3d makes its passes: gpgpu3d's shader, with the `meetCount` and
// `meetOf` mlsmpm3d's GRID and G2P passes ask, which are gpgpu3d's `gpCount` and, of its `i`-th thing,
// `gpPushOf` and `gpVel`. gpgpu3d fills its texture in its own `afterTick`, before mlsmpm3d's.
import type { Plugins } from '#engine/browser.ts'
import type { Solids } from '#plugins/mlsmpm3d/mlsmpm3d.plugin.ts'

export const solids: Solids = (plugins: Plugins) => {
  const { glsl, uniforms } = plugins.gpgpu3d.shader(plugins, 'mlsmpm3d')
  return {
    glsl: `${glsl}
int meetCount() { return gpCount; }
bool meetOf(int i, vec3 x, vec3 was, float clear, out vec3 normal, out float depth, out vec3 vel) {
  int s = gpThing(i);
  vel = gpVel(s);
  return gpPushOf(s, x, was, clear, normal, depth);
}
`,
    uniforms,
  }
}
