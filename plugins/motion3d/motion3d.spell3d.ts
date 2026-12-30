// motion3d's mod for spell3d (`addons/scenemanager`'s mods). A scene with `world.spell3d.mods: { body: 'motion3d', hand:
// 'motion3d' }` has a body motion3d plays cast spell3d's spells, each played by a key of its motion3d file.
//
// `body(w, me)`, the server's, is spell3d's `Body` of the row: `pos` and `yaw`, the fields its kind's `reads` names; the `motion` and
// the `clip` it plays and `t`, the seconds into it; and `press(key)`, motion3d's `press`, with the row's `stick` where it has one.
//
// `hand(plugins, row, bone)`, the page's, is where that bone of the row's body is drawn, [x, y, z], or undefined while the
// body is not. A bone the body has not throws.
import type { Object3D } from 'three'
import type { Plugins } from '#engine/browser.ts'
import type { Row, W } from '#engine/engine.ts'
import type { Body } from '#plugins/spell3d/spell3d.sim.ts'
import { press } from './motion3d.sim.ts'
import { playKind, readsOf } from './motion3d.play.ts'

export function body(w: W, me: Row): Body {
  const reads = readsOf(w, playKind(me)), d = me.data
  return { pos: d[reads.pos], yaw: d[reads.yaw], motion: d.motion, clip: d.clip, t: d.clipT, press: key => press(me, w, key, d.stick ?? [0, 0]) }
}

export function hand(plugins: Plugins, row: Row, bone: string): number[] | undefined {
  const { motion3d } = plugins
  if (!motion3d.model(row.id)) return undefined
  const socket: Object3D | undefined = motion3d.socket(row.id, bone)
  if (!socket) throw new Error(`motion3d: the body of the ${row.kind} has no bone ${bone}, which a spell is held on`)
  socket.updateWorldMatrix(true, false)
  const e = socket.matrixWorld.elements
  return [e[12], e[13], e[14]]
}
