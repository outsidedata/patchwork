// The browser half of animal3d: every animal lying along the land it stands on, or banked and pitched in the air it flies
// in. anim draws each row of a kind whose definition gives `lays` as the item its kind names, turned to the row's yaw in
// its own tick. This plugin, listed in the scene's `plugins` after anim and before render3d, lays the row's `pitch` and `roll` on that body, in its own frame, ahead +z and left +x. A definition's `lays` is
// `{ pitch, roll }`, each a sign: 1 lays the row's value on as it stands, −1 the other way round. walker's body rolls
// positive with its left side up (`animal3d.sim.ts`, Lying on a slope) and flyer3d's rolls positive into a turn of rising
// yaw, left side down, so a walker's kind lays `{ pitch: 1, roll: 1 }` and a flyer's `{ pitch: 1, roll: -1 }`. One of these
// per client, with nothing of its own to keep.
//
// A row of an animal the definitions give an `item` and a `measure` (the animal body, `animal3d.sim.ts`, and the NPC bodies,
// `animal3d.npc3d.ts`; the row's `as` names it, else its kind)
// is drawn here and not by anim: item3d's `mesh(item)` of that item, in a group turned half round about y as a pro-ng kit thing faces −z and a body faces +z, the
// group placed at the row's `pos`, turned to its `yaw`, and laid by `pitch` and `roll` as above, and the object posed each
// frame by item3d's `pose` at the clip of the row's `verb`, `clipT` seconds in. Made once `ready(item)` is true, taken off
// the scene when the row ends and when the client closes. It needs item3d listed before it and render3d after.
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import { defsOf } from '#plugins/loader/loader.sim.ts'

export function animal3d() {
  const drawn = new Map<number, THREE.Group>()
  let scene: THREE.Scene | undefined
  return {
    tick(plugins: Plugins) {
      const defs = defsOf(plugins.wire)
      const T = plugins.render3d.THREE as typeof THREE
      const ahead = new T.Vector3(1, 0, 0), along = new T.Vector3(0, 0, 1), up = new T.Vector3(0, 1, 0)
      scene = plugins.render3d.scene
      const seen = new Set<number>()
      for (const row of plugins.wire.rows) {
        const animal = defs[typeof row.data.as === 'string' ? row.data.as : row.kind]
        const lays = (animal?.lays ?? defs[row.kind]?.lays) as { pitch: number; roll: number } | undefined
        const item = animal?.measure !== undefined ? (animal.item as string | undefined) : undefined
        if (item !== undefined) {
          if (!plugins.item3d.ready(item) || row.data.verb === '') continue
          seen.add(row.id)
          let group = drawn.get(row.id)
          if (group && group.userData.item !== item) {
            plugins.render3d.scene.remove(group)
            group = undefined
          }
          if (!group) {
            const object = plugins.item3d.mesh(item) as THREE.Object3D
            object.quaternion.setFromAxisAngle(up, Math.PI)
            group = new T.Group()
            group.userData.item = item
            group.add(object)
            plugins.render3d.scene.add(group)
            drawn.set(row.id, group)
          }
          const [x, y, z] = row.data.pos as number[]
          group.position.set(x, y, z)
          group.quaternion.setFromAxisAngle(up, row.data.yaw)
          if (lays) group.quaternion.multiply(new T.Quaternion().setFromAxisAngle(ahead, -row.data.pitch * lays.pitch)).multiply(new T.Quaternion().setFromAxisAngle(along, row.data.roll * lays.roll))
          plugins.item3d.pose(group.children[0], [{ clip: row.data.verb, t: row.data.clipT }])
          continue
        }
        if (lays === undefined) continue
        const body = plugins.anim.model(row.id) as THREE.Object3D | undefined
        if (!body) continue
        body.quaternion
          .multiply(new T.Quaternion().setFromAxisAngle(ahead, -row.data.pitch * lays.pitch))
          .multiply(new T.Quaternion().setFromAxisAngle(along, row.data.roll * lays.roll))
      }
      for (const [id, group] of drawn) if (!seen.has(id)) {
        plugins.render3d.scene.remove(group)
        drawn.delete(id)
      }
    },
    close() {
      for (const group of drawn.values()) scene?.remove(group)
      drawn.clear()
    },
  }
}
