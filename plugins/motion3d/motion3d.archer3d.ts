// motion3d's mod for archer3d (`addons/scenemanager`'s mods). A scene with `world.archer3d.mods: { body: 'motion3d' }`
// has a body motion3d plays draw archer3d's bows: each state of a shot is a motion of its motion3d file, over the upper
// half, and each is started by its key.
//
// `body(w, me)`, the server's, is archer3d's `Body` of the row: `over`, the motion its upper half plays (`upperMotion`);
// `under`, its body's (`motion`); `pos`, its feet, the field its kind's `reads` names; `motions` and `keys`, every motion
// of the activities the anywhere shape gives it, and every key one is played by; and `press(key)`, motion3d's `press`,
// the stick let go of, since no motion of a bow asks which way it points.
//
// `carried(plugins, row, item)`, the page's, is the prop of the row's body that is a copy of the item, as motion3d has
// hung it this frame, or undefined while it is not made, or is not in the hands.
import type { Object3D } from 'three'
import type { Plugins } from '#engine/browser.ts'
import type { Row, W } from '#engine/engine.ts'
import type { Body } from '#plugins/archer3d/archer3d.sim.ts'
import { activityOf, anywhere, press } from './motion3d.sim.ts'
import { playKind, propName, propsOf, readsOf } from './motion3d.play.ts'

export function body(w: W, me: Row): Body {
  const all = anywhere(me, w).flatMap(word => Object.entries(activityOf(w, me, word).motions))
  return {
    over: me.data.upperMotion ?? null,
    under: me.data.motion ?? null,
    pos: me.data[readsOf(w, playKind(me)).pos],
    motions: all.map(([name]) => name),
    keys: all.flatMap(([, m]) => (m.press ? [m.press] : [])),
    press: key => press(me, w, key, [0, 0]),
  }
}

export function carried(plugins: Plugins, row: Row, item: string): Object3D | undefined {
  const i = propsOf(plugins, playKind(row)).findIndex(p => propName(p) === item)
  const prop: Object3D | undefined = i < 0 ? undefined : plugins.motion3d.props(row.id)[i]
  return prop?.visible ? prop : undefined
}
