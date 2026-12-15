// anim's mod for fight3d (`addons/scenemanager`'s Mods): the word `anim`, a struck body anim poses and plays. A scene
// names it in `world.fight3d.mods.behaviors: ['anim']`, and a kind of `world.fight3d.kinds` that gives `anim` is one,
// its numbers:
//   react  `{ small: { front, back, left, right }, large: { front, back, left, right }, low }`, which a kind may
//          leave out: the clip played for a blow by its weight and the side it came from, and `low` for a blow on a
//          limb of the kind's `low`. A kind that gives none plays no clip: its reaction is fight3d's jolt alone.
//   down, up   `{ front, back, left, right }` each, which a kind with a fight3d `knockdown` gives: the clip that lays
//              the body down and the clip that gets it up, by the side the blow came from.
// Its parts:
//   react      plays that clip as an act that does not hold (anim's `play`), when the kind gives `react`.
//   fall, rise plays the `down` clip as an act that holds where it ends, and later the `up` clip as one that does not;
//              a side the kind gives no clip for throws, naming it.
//   reacting   whether the row plays an act (its `state`), a reaction among them.
//   joint      where the joint whose name ends with the suffix stands in the world, as anim poses the body this
//              step (`posed`), turned by the row's yaw and moved to its feet, as its `reads` name them.
// The jolt fight3d springs is drawn by anim through its own mod, `bends` (`plugins/fight3d/fight3d.anim.ts`).
import type { Row } from '#engine/engine.ts'
import type { Body } from '#plugins/fight3d/fight3d.sim.ts'
import { Vector3 } from 'three'
import { animKind, play, posed, readsOf } from './anim.sim.ts'
import * as math from '#plugins/math/math.sim.ts'

type Numbers = {
  react?: { small: Record<string, string>; large: Record<string, string>; low: string }
  down?: Record<string, string>
  up?: Record<string, string>
}

// A clip the kind's numbers give for a side, or a throw naming it.
function clipFor(me: Row, n: Numbers, part: 'down' | 'up', side: string): string {
  const clip = n[part]?.[side]
  if (!clip) throw new Error(`fight3d kinds.${me.kind}'s anim gives no ${part} clip for ${side}`)
  return clip
}

const anim: Body = {
  react(_w, me, n: Numbers, hurt) {
    if (!n.react) return
    play(me, hurt.low ? n.react.low : n.react[hurt.weight][hurt.side], { holds: false })
  },
  fall(_w, me, n: Numbers, hurt) {
    play(me, clipFor(me, n, 'down', hurt.side), { holds: true })
  },
  rise(_w, me, n: Numbers, side) {
    play(me, clipFor(me, n, 'up', side), { holds: false })
  },
  reacting(_w, me) {
    return me.data.state === 'act'
  },
  joint(w, me, _n, suffix) {
    const bones = posed(w, me)
    const name = [...bones.keys()].find(b => b.endsWith(suffix))
    if (!name) throw new Error(`fight3d: the skeleton of ${animKind(me)} has no joint ending ${suffix}`)
    const v = new Vector3().setFromMatrixPosition(bones.get(name)!)
    const reads = readsOf(w, animKind(me))
    const pos: number[] = me.data[reads.pos] ?? [0, 0, 0]
    const yaw: number = me.data[reads.yaw] ?? 0
    const c = math.cos(yaw), s = math.sin(yaw)
    return [pos[0] + v.x * c + v.z * s, pos[1] + v.y, pos[2] - v.x * s + v.z * c]
  },
}

export const behaviors = (): Record<string, Body> => ({ anim })
