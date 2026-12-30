// puppet3d's mod for gpgpu3d (`addons/scenemanager`'s mods), the page's: the bodies puppet3d draws as things
// on the GPU. A scene with `world.gpgpu3d.mods: { things: ['puppet3d'], behaviors: ['anim'] }`, and puppet3d
// listed, has every body of a kind `world.puppet3d.capsules` names met by whatever asks gpgpu3d: a mane
// lying on a horse's neck, a particle bounced off it.
//
// `world.puppet3d.capsules` is `{ <kind>: [{ from, to, radius }, { bone, at, radius }, …] }`: each a capsule
// `radius` metres round between the bones named `from` and `to`, or a ball carried by the bone named
// `bone`, `at` [x, y, z] metres in its frame. A bone is the first of the row's bodies' whose name ends
// with the name given.
//
// `things(plugins, near)` hands back, for every row puppet3d draws whose kind is named there and whose
// bodies are made, each one whose middle is within `near.reach` of `near.at`: `{ capsule: { key, a, b,
// radius } }`, `key` its row and its place in the list, `a` and `b` where its bones stand as they are when
// it is asked. A capsule is anim's word (`plugins/anim/anim.gpgpu3d.ts`), so the scene names anim under
// `behaviors`. One that names a bone the body has none of throws, naming the kind and the bone.
import type { SkinnedMesh } from 'three'
import type { Plugins } from '#engine/browser.ts'
import type { Row } from '#engine/engine.ts'
import type { Held } from '#plugins/anim/anim.gpgpu3d.ts'
import { carried, type Near, type Thing } from '#plugins/gpgpu3d/gpgpu3d.sim.ts'

type Capsule = { from: string; to: string; radius: number } | { bone: string; at: number[]; radius: number }

// A body's capsules as they stand, none until its bodies are made.
export function capsules(plugins: Plugins, r: Row): Held[] {
  const list = (plugins.wire.scene.world!.puppet3d.capsules as Record<string, Capsule[]> | undefined)?.[r.kind]
  const bodies: SkinnedMesh[] = list ? plugins.puppet3d.bodies(r.id) : []
  if (!list || !bodies.length) return []
  const end = (on: string, at = [0, 0, 0]) => {
    const bone = bodies.flatMap(b => b.skeleton.bones).find(b => b.name.endsWith(on))
    if (!bone) throw new Error(`puppet3d capsules.${r.kind} runs to the bone ${on}, which the body has none of`)
    return carried(bone.matrixWorld.elements, at)
  }
  return list.map((c, i) => {
    const a = 'bone' in c ? end(c.bone, c.at) : end(c.from)
    return { key: `${r.id} ${i}`, a, b: 'bone' in c ? a : end(c.to), radius: c.radius }
  })
}

export function things(plugins: Plugins, near: Near): Thing[] {
  return plugins.wire.rows.flatMap(r => capsules(plugins, r))
    .filter(c => Math.hypot((c.a[0] + c.b[0]) / 2 - near.at[0], (c.a[1] + c.b[1]) / 2 - near.at[1], (c.a[2] + c.b[2]) / 2 - near.at[2]) <= near.reach)
    .map(capsule => ({ capsule }))
}
