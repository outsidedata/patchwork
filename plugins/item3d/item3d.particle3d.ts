// item3d's mod for particle3d (`addons/scenemanager`'s mods), the page's. A scene with `world.particle3d.mods: {
// sources: ['item3d'] }` burns every item's own effects on it: each spawn of an item's sidecar (`{ effect, at, dir
// }`, the kit kind's effects as pro-ng wrote them) is a source of particle3d's that names its own effect, at the
// spawn's point and along its way as the item stands this frame, for every copy of the item drawn: lying loose, hung
// on a bone by anim or motion3d, or held by one of crowd3d's people. particle3d keeps the effect running on it and
// stops it the frame the copy is gone; an effect's lamp shines through lights3d as any effect's does.
//
// The scene's effects file lists each item's `<item>.effects.json` under `files` (the bake's items tool writes it
// and hands back the names), and particle3d is listed after the plugins that pose the bodies, so a source is where
// its item is drawn.
//
// With `world.particle3d.mods: { behaviors: [..., 'item3d'] }`, `behaviors()` is `{ item }`, particle3d's Drawer for
// that word: a layer that gives `"item": { "item": "<item>" }` draws each of its particles as a copy of that item of
// `world.item3d.items`, at the particle's place, turned by its turn and its size times the item's own (a size of 1 is
// the item as it was built), in supershader3d's looks: a case thrown from a gun's port is the kit's own spent case,
// tumbling, falling and bouncing as the layer's particles do. An item that stands still is drawn instanced, one draw
// for every copy of each call it is drawn in (item3d's `parts`), never culled, its `userData.bounds` the sphere round
// every copy each frame they are put; an item that moves (a skin, morph targets) is drawn as copies `mesh` makes, as
// many kept as the most particles drawn at once, those not wanted that frame hidden, each saying where it is as `mesh`
// says. The
// numbers are `{ item }` and nothing else; an item `world.item3d.items` has not throws, naming it. Nothing is drawn
// until the item is made.
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import type { Drawer, Sources } from '#plugins/particle3d/particle3d.plugin.ts'

export const sources: Sources = (plugins: Plugins) => plugins.item3d.sources()

type Numbers = { item: string }

export function behaviors(): Record<string, Drawer> {
  return {
    item: {
      check(data: Numbers, what, world) {
        if (typeof data !== 'object' || data === null) throw new Error(`${what} ${JSON.stringify(data)} is not { item }`)
        for (const k of Object.keys(data)) if (k !== 'item') throw new Error(`${what} has ${k}, and an item is { item }`)
        if (typeof data.item !== 'string') throw new Error(`${what} item ${JSON.stringify(data.item)} is not an item's name`)
        if (!world.item3d?.items?.[data.item]) throw new Error(`${what} is the item ${data.item}, which world.item3d.items has not`)
      },
      draw(data: Numbers, { plugins }) {
        const item3d = plugins.item3d
        if (!item3d) throw new Error(`particle3d draws the item ${data.item} through item3d, which this scene does not list`)
        if (!item3d.ready(data.item)) return undefined
        const T: typeof THREE = plugins.render3d.THREE
        const scene: THREE.Scene = plugins.render3d.scene
        const m = new T.Matrix4(), at = new T.Vector3(), q = new T.Quaternion(), s = new T.Vector3()
        let still: THREE.InstancedMesh[] | undefined
        let room = 0
        const copies: THREE.Object3D[] = []
        // the instanced meshes, made again twice as big when the particles outgrow them
        const grow = (n: number) => {
          if (n <= room) return
          for (const x of still ?? []) { x.removeFromParent(); x.dispose() }
          room = Math.max(16, 2 ** Math.ceil(Math.log2(n)))
          still = item3d.parts(data.item).map((p: { call: string; geometry: THREE.BufferGeometry }) => {
            const x = new T.InstancedMesh(p.geometry, plugins.supershader3d.material(p.call), room)
            x.castShadow = x.receiveShadow = true
            x.frustumCulled = false
            x.userData.moving = true
            x.userData.bounds = new T.Sphere().makeEmpty()
            scene.add(x)
            return x
          })
        }
        const moves: boolean = item3d.moves(data.item)
        return {
          put(list) {
            if (!moves) {
              grow(list.length)
              for (const x of still!) {
                list.forEach((p, i) => {
                  m.compose(at.fromArray(p.at), q.fromArray(p.rot), s.setScalar(p.size))
                  x.setMatrixAt(i, m)
                })
                x.count = list.length
                x.instanceMatrix.needsUpdate = true
                // where its copies are this frame, the sphere round every one
                x.computeBoundingSphere()
                ;(x.userData.bounds as THREE.Sphere).copy(x.boundingSphere!).applyMatrix4(x.matrixWorld)
              }
              return
            }
            while (copies.length < list.length) {
              const c = item3d.mesh(data.item)
              scene.add(c)
              copies.push(c)
            }
            copies.forEach((c, i) => {
              const p = list[i]
              c.visible = !!p
              if (!p) return
              c.position.fromArray(p.at)
              c.quaternion.fromArray(p.rot)
              c.scale.setScalar(p.size)
            })
          },
          dispose() {
            for (const x of still ?? []) { x.removeFromParent(); x.dispose() }
            for (const c of copies) c.removeFromParent()
            copies.length = 0
          },
        }
      },
    },
  }
}
