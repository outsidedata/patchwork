// anim's mod for guns3d (`addons/scenemanager`'s mods). A scene with `world.guns3d.mods: { holder: 'anim', body:
// 'anim' }` puts the guns of the bodies anim draws in their hands.
//
// `holder(plugins, row)`, the page's, is the body this page's anim draws for the row: `{ kind, root, limp }`, the anim
// kind it is drawn by (`as`, else its own kind), which the guns3d sheet's `holders` knows it by, its model root, and
// whether it lies limp by the field its kind's `reads` names `limp`. It is undefined for a row of a kind anim does not
// draw, and for one whose model is not built yet.
//
// `body(w, row)`, the server's, is the same body as the rule knows it: `{ kind, pos, yaw }`, its anim kind and the
// fields its kind's `reads` names `pos` and `yaw`, where anim stands its model root and the way it turns it (a body of
// yaw 0 faces +z). A row of a kind anim does not draw throws, naming it.
import type { Object3D } from 'three'
import type { Plugins } from '#engine/browser.ts'
import type { Row, W } from '#engine/engine.ts'
import { animKind, numbersOf, readsOf } from './anim.sim.ts'

export function body(w: W, row: Row): { kind: string; pos: number[]; yaw: number } {
  const kind = animKind(row)
  if (!numbersOf(w).kinds[kind]) throw new Error(`anim: the ${row.kind} ${row.id} holds a gun as the anim kind ${kind}, which world.anim.kinds has not`)
  const r = readsOf(w, kind)
  return { kind, pos: row.data[r.pos], yaw: row.data[r.yaw] }
}

export function holder(plugins: Plugins, row: Row): { kind: string; root: Object3D; limp: boolean } | undefined {
  const kind = animKind(row)
  if (!numbersOf(plugins.wire).kinds[kind]) return undefined
  const root: Object3D | undefined = plugins.anim.model(row.id)
  if (!root) return undefined
  return { kind, root, limp: !!row.data[readsOf(plugins.wire, kind).limp] }
}
