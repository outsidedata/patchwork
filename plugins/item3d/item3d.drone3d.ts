// item3d's mod for drone3d (`addons/scenemanager`'s mods), the page's. A scene with `world.drone3d.mods: { items: 'item3d' }`
// draws every drone as the item of `world.item3d.items` of its own name (`plugins/drone3d/drone3d.plugin.ts`): `items(plugins)`
// hands drone3d item3d's `ready(item)` and `mesh(item)`, and `aim(object, item, way)`, which turns the item's camera on its three
// joints, `pan`, `roll` on it and `tilt` on that, each about the axis its sidecar gives.
import type * as THREE from 'three'
import type { Items } from '#plugins/drone3d/drone3d.plugin.ts'

export const items: Items = plugins => ({
  ready: item => plugins.item3d.ready(item),
  mesh: item => plugins.item3d.mesh(item),
  aim(object, item, way) {
    const T = plugins.render3d.THREE as typeof THREE, { bones } = (object as THREE.SkinnedMesh).skeleton
    const { x, y, z } = new T.Euler().setFromQuaternion(way, 'YZX'), turns = new T.Vector3(x, y, z)
    for (const { bone, joint, axis } of plugins.item3d.sidecar(item).clips.joints) {
      if (!['pan', 'roll', 'tilt'].includes(bone)) continue
      const about = new T.Vector3(...axis)
      bones[joint].quaternion.setFromAxisAngle(about, turns.dot(about))
    }
  },
})
