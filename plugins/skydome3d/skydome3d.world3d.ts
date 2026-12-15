// skydome3d's mod for world3d (`addons/scenemanager`'s mods). A scene with `world.world3d.mods: { sky: 'skydome3d' }`
// (written by world3d's bake from the place's world file) hands world3d the sky's key light, which world3d lets into a
// room with a way out to the sky (`letIn`, shadow3d's room part).
//
// `sky(plugins)` is `key`, the unit way toward the body the key light shines from, the sun or the moon, `keyColor`, its
// colour times its strength, a flash and all, as skydome3d's `light()` has them, and `keyLight`, the key light itself,
// the three DirectionalLight; undefined until the sky has drawn its first
// frame. skydome3d sets them in its `afterTick`, so a scene lists skydome3d before world3d, which asks it in its own.
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'

export const sky = (plugins: Plugins): { key: THREE.Vector3; keyColor: THREE.Color; keyLight: THREE.DirectionalLight } | undefined => {
  const light = plugins.skydome3d.light(), keyLight = plugins.skydome3d.key()
  return light && keyLight ? { key: light.key, keyColor: light.keyColor, keyLight } : undefined
}
