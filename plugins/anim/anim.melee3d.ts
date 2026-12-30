// anim's mod for melee3d (`addons/scenemanager`'s Mods): the word `anim`, a body anim poses, so melee3d finds
// its hand and its limbs where anim draws them. A scene names it in `world.melee3d.mods.behaviors: ['anim']`, and a
// kind of `world.melee3d.kinds` that gives `{ anim: {} }` is one; it has no numbers of its own.
//
// The body is posed as anim's browser half draws it from the row's fields (anim's `posed`): every clip it
// blends, the upper body's gestures and the pinned hips, down the skeleton; then turned by the row's yaw and
// moved to its feet, as the row's `reads` name them. A body lying limp (its `reads.limp`) has no hand and no
// limb.
//   hand      the joint the rig's `holds` gives for the first of its weapons the row's stance draws (the rig's `show` for the
//             row's stance lists it, or the rig has no `show`), and the way it points from there; none once a limb the
//             row's `off` lists takes that joint with it, a hand cut off taking its sword.
//   blades    none of its own.
//   limbs     each of melee3d's limbs the row's `off` does not list, from the joint `from` to the joint `to`.
//   swinging  a clip with a `hit` marker: the one on the upper channel while a gesture there has weight,
//             else the one the row plays as its act. It is open the whole clip, and its strike is the
//             marker's time less the playhead.
import type { Row, W } from '#engine/engine.ts'
import type { Wire } from '#engine/browser.ts'
import type { Body, Limb, Limbs, Swinging } from '#plugins/melee3d/melee3d.sim.ts'
import { Vector3 } from 'three'
import { animKind, clipOf, posed, readsOf, rigOf, skeletonOf, stanceOf, type Skeleton } from './anim.sim.ts'
import * as math from '#plugins/math/math.sim.ts'

// A vector in the body's frame turned to the world by `yaw` about y (yaw θ faces (sin θ, cos θ)).
const turn = (v: Vector3, yaw: number) => {
  const c = math.cos(yaw), s = math.sin(yaw)
  return [v.x * c + v.z * s, v.y, -v.x * s + v.z * c]
}

// A body's posed skeleton, its joints and the place it stands, or undefined for one lying limp.
function standing(from: W | Wire, me: Row) {
  const d = me.data
  const kind = animKind(me)
  const reads = readsOf(from, kind)
  if (d[reads.limp]) return undefined
  const pos: number[] = d[reads.pos] ?? [0, 0, 0]
  const yaw: number = d[reads.yaw] ?? 0
  const place = (v: Vector3) => {
    const t = turn(v, yaw)
    return [pos[0] + t[0], pos[1] + t[1], pos[2] + t[2]]
  }
  return { sk: skeletonOf(from, kind), place, bones: posed(from, me), off: (d.off ?? []) as string[] }
}

// Whether `bone` is `above` or below it in the skeleton.
const under = (sk: Skeleton, bone: string, above: string) => {
  for (let b: string | null = bone; b; b = sk.bones[b].parent) if (b === above) return true
  return false
}

// The seconds of a clip's `hit` marker, or undefined for a clip that has none.
const hitOf = (from: W | Wire, me: Row, clip: string) => clipOf(rigOf(from, animKind(me)), clip).markers.find(m => m.name === 'hit')?.t

const anim: Body = {
  hand(from, me) {
    const kind = animKind(me), rig = rigOf(from, kind)
    const shown = rig.show?.[stanceOf(rig, me.data)]
    const held = Object.entries(rig.holds ?? {}).find(([mesh]) => !shown || shown.includes(mesh))?.[1]
    const body = held && standing(from, me)
    if (!body) return null
    const limbs: Limbs = ('find' in from ? from.world : from.scene.world!).melee3d.limbs ?? {}
    if (body.off.some(limb => limbs[limb] && under(body.sk, held.bone, limbs[limb].from))) return null
    const m = body.bones.get(held.bone)
    if (!m) throw new Error(`melee3d: ${kind}'s rig holds a weapon in ${held.bone}, and its skeleton has no such joint`)
    const at = body.place(new Vector3().setFromMatrixPosition(m))
    const end = body.place(new Vector3().fromArray(held.way).transformDirection(m).add(new Vector3().setFromMatrixPosition(m)))
    return { at, way: end.map((v, i) => v - at[i]) }
  },
  blades: () => [],
  limbs(from, me, _n, limbs): Limb[] {
    const body = standing(from, me)
    if (!body) return []
    const at = (bone: string) => {
      const m = body.bones.get(bone)
      if (!m) throw new Error(`melee3d: the skeleton of ${animKind(me)} has no joint ${bone}`)
      return body.place(new Vector3().setFromMatrixPosition(m))
    }
    return Object.entries(limbs).filter(([limb]) => !body.off.includes(limb)).map(([limb, l]) => ({ limb, a: at(l.from), b: at(l.to), radius: l.radius }))
  },
  limp(from, me, _n) {
    return !!me.data[readsOf(from, animKind(me)).limp]
  },
  swinging(from, me, _n): Swinging | null {
    const d = me.data
    if (d.upper != null && d.upperW > 0) {
      const hit = hitOf(from, me, d.upper)
      if (hit !== undefined) return { swing: d.upper, open: true, strike: hit - d.upperT }
    }
    if (d.state === 'act' && d.clip != null) {
      const hit = hitOf(from, me, d.clip)
      if (hit !== undefined) return { swing: d.clip, open: true, strike: hit - d.clipT }
    }
    return null
  },
}

export const behaviors = (): Record<string, Body> => ({ anim })
