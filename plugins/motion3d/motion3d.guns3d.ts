// motion3d's mod for guns3d (`addons/scenemanager`'s mods). A scene with `world.guns3d.mods: { holder: 'motion3d',
// body: 'motion3d' }` puts the guns of the bodies motion3d draws in their hands, as anim's mod does for anim's.
//
// `holder(plugins, row)`, the page's, is the body this page's motion3d draws for the row: `{ kind, root, limp }`, the
// motion3d kind it is played by (`as`, else its own kind), which the guns3d sheet's `holders` knows it by, its model
// root, and whether it lies limp by the field its kind's `reads` names `limp`. It is undefined for a row of a kind
// motion3d does not draw, and for one whose model is not built yet.
//
// `body(w, row)`, the server's, is the same body as the rule knows it: `{ kind, pos, yaw }`, its motion3d kind and the
// fields its kind's `reads` names `pos` and `yaw`. A row of a kind motion3d does not draw throws, naming it.
import type { Object3D } from 'three'
import type { Plugins } from '#engine/browser.ts'
import type { Row, W } from '#engine/engine.ts'
import { playKind, readsOf } from './motion3d.play.ts'

export function body(w: W, row: Row): { kind: string; pos: number[]; yaw: number } {
  const kind = playKind(row)
  if (!w.world.motion3d?.kinds?.[kind]) throw new Error(`motion3d: the ${row.kind} ${row.id} holds a gun as the motion3d kind ${kind}, which world.motion3d.kinds has not`)
  const r = readsOf(w, kind)
  return { kind, pos: row.data[r.pos], yaw: row.data[r.yaw] }
}

export function holder(plugins: Plugins, row: Row): { kind: string; root: Object3D; limp: boolean } | undefined {
  const kind = playKind(row)
  if (!plugins.wire.scene.world?.motion3d?.kinds?.[kind]) return undefined
  const root: Object3D | undefined = plugins.motion3d.model(row.id)
  if (!root) return undefined
  return { kind, root, limp: !!row.data[readsOf(plugins.wire, kind).limp] }
}
