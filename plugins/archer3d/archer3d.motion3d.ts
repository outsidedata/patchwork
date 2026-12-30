// archer3d's mod for motion3d (`addons/scenemanager`'s mods), the page's. A scene with `world.motion3d.mods: { props:
// 'archer3d' }` puts archer3d's bows in the hands of the bodies motion3d plays: a prop of a kind that names a bow's
// `item`, `world.motion3d.kinds.<kind>.props: [{ item, bone, at, turn }]`, held by the carry its motions name.
//
// `props(plugins)` hands motion3d `ready(item)`, item3d's, and `make(item)`: a new copy of the item from item3d's `mesh`
// with three empties on it, since an item has none of its own: `grip`, at the bow's `grip`, which the carry sets in the
// hand and motion3d aims by; `string`, at the middle of its string, which archer3d moves as the bow bends; and `hand`,
// riding `string` at its `hand`, which a carry's `limbs` may have the hand that draws it reach. An item
// no bow of the archery file names throws. `held(kind)` is [], archer3d hanging nothing a kind does not list.
import type { Object3D } from 'three'
import type { Plugins } from '#engine/browser.ts'
import type { Props } from '#plugins/motion3d/motion3d.plugin.ts'
import { archeryOf, inItem } from './archer3d.sim.ts'

const DEG = Math.PI / 180

export const props: Props = (plugins: Plugins) => ({
  ready: item => plugins.item3d.ready(item),
  make(item) {
    const bow = Object.values(archeryOf(plugins.wire).bows).find(b => b.item === item)
    if (!bow) throw new Error(`archer3d: the prop ${item} is the item of no bow in the archery file`)
    const object = plugins.item3d.mesh(item)
    const T = plugins.render3d.THREE
    const empty = (on: Object3D, name: string, at: number[], turn: number[]) => {
      const e = new T.Object3D()
      e.name = name
      e.position.fromArray(inItem(at))
      e.rotation.set(turn[0] * DEG, turn[1] * DEG, turn[2] * DEG)
      on.add(e)
      return e
    }
    empty(object, 'grip', bow.grip.at, bow.grip.turn)
    const string = empty(object, 'string', bow.string.relaxed, [0, 0, 0])
    empty(string, 'hand', bow.string.hand.at, bow.string.hand.turn)
    return object
  },
  held: () => [],
})
