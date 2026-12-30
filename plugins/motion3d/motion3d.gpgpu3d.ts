// motion3d's mod for gpgpu3d (`addons/scenemanager`'s mods), the page's: the bodies motion3d draws as things
// on the GPU. A scene with `world.gpgpu3d.mods: { things: ['motion3d'], behaviors: ['anim'] }`, and motion3d
// listed, has every body of a kind that has capsules (`world.motion3d.kinds.<kind>.capsules`, and those the
// `capsules` mod gives the kind, item3d's off its bodies sheet: `motion3d.play.ts`'s `capsulesOf`) met by
// whatever asks gpgpu3d: a cape draped on the body that wears it, a particle bounced off it.
//
// `things(plugins, near)` hands back, for every row motion3d draws whose kind has capsules and whose
// model is made, each capsule whose middle is within `near.reach` of `near.at`: `{ capsule: { key, a, b,
// radius } }`, `key` its row and its place in the list, `a` and `b` where its two bones stand as they are
// when it is asked, bent, aimed and carried as motion3d left them; a ball, `{ bone, at, radius }`, is a
// capsule whose two ends are the one point its bone carries. A capsule is anim's word
// (`plugins/anim/anim.gpgpu3d.ts`), so the scene names anim under `behaviors`. A capsule that names a bone
// the body has none of throws, naming the kind and the bone.
import type { Plugins } from '#engine/browser.ts'
import type { Row } from '#engine/engine.ts'
import { carried, type Near, type Thing } from '#plugins/gpgpu3d/gpgpu3d.sim.ts'
import type { Held } from '#plugins/anim/anim.gpgpu3d.ts'
import type { Numbers } from './motion3d.sim.ts'
import { capsulesOf, playKind } from './motion3d.play.ts'

// A body's capsules as they stand, none until its model is made.
export function capsules(plugins: Plugins, r: Row): Held[] {
  const of = playKind(r)
  if (!plugins.motion3d.model(r.id)) return []
  const end = (on: string, at = [0, 0, 0]) => {
    const bone = plugins.motion3d.socket(r.id, on)
    if (!bone) throw new Error(`motion3d: a capsule of the kind ${of} runs to the bone ${on}, which the body has none of`)
    return carried(bone.matrixWorld.elements, at)
  }
  return capsulesOf(plugins, of).map((c, i) => {
    const a = 'bone' in c ? end(c.bone, c.at) : end(c.from)
    return { key: `${r.id} ${i}`, a, b: 'bone' in c ? a : end(c.to), radius: c.radius }
  })
}

export function things(plugins: Plugins, near: Near): Thing[] {
  const kinds = (plugins.wire.scene.world?.motion3d as Numbers | undefined)?.kinds ?? {}
  return plugins.wire.rows.filter(r => kinds[playKind(r)]).flatMap(r => capsules(plugins, r))
    .filter(c => Math.hypot((c.a[0] + c.b[0]) / 2 - near.at[0], (c.a[1] + c.b[1]) / 2 - near.at[1], (c.a[2] + c.b[2]) / 2 - near.at[2]) <= near.reach)
    .map(capsule => ({ capsule }))
}
