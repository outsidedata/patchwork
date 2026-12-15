// shapes3d's mod for walker (`addons/scenemanager`'s mods). A scene with `world.walker.mods: { fixed:
// 'shapes3d', behaviors: 'shapes3d' }` has walker's bodies walk round shapes3d's shapes.
//
// `fixed(w, x, z, r)` is every shape whose footprint reaches within r of (x, z): they never move.
// `behaviors()` delivers walker `box`, a box's footprint, its four corners with no rounding (`corners`);
// walker has `cylinder` of its own.
//
// `ground(w, feet, k)` is shapes3d as the ground itself: the ground a body whose feet stand at y =
// `feet` walks on, for its rule to hand walker's `walk`, `slide`, `carry` and `seek` in place of
// `groundOf`, with `k` the body's walker numbers (`numbers`). Its `height` over (x, z) is the top of
// the highest shape there no more than the body's `step` above its feet, each word's `top`, or the land
// under the shapes (`land`, `world.shapes3d.mods.height`) where that is higher or no shape covers it.
// Its `solids` are every shape that stands in the way, a cylinder or a box, whose top rises past that
// and whose underside starts below the body's head (`feet` + `height`): the body walks round it. So a
// body steps up a stair of boxes, walks up a tilted plane, walks under a box raised over its head on
// the land below, and once it has climbed onto that box, stands on it. A scene whose rules walk on it
// names shapes3d in `world.walker.mods.behaviors`, for the boxes' footprints, and not in `fixed`, which
// would hand walker every box as a wall.
//
// Walker asks the ground many times a step for every body, each time about a place near that body, so
// this mod reads a truth's shapes once, the first time it is asked, since none moves (`standing`): every
// one in `shapes`' order, the top over each one's middle for one that stands in the way, and by each
// square of the ground SQUARE metres a side the shapes whose footprint's box (its middle, and the most it
// reaches from it) takes in some of that square. `height` reads the shapes of the square (x, z) is in,
// and `solids` and `fixed` those of the squares within r, in `shapes`' order: every shape whose footprint
// covers the place or reaches within r is among them, so each answers as it would over every shape, and
// a body on a ground of a thousand shapes reads the few round it. A shape moved (`move`) has the truth's
// shapes read again, the next time any is asked.
//
// Its `roof(x, z, r)` is the lowest underside at or over the body's head (`feet` + `height`) of the
// shapes reaching within r of (x, z), Infinity where there is none: walker stops a rising head there.
//
// The ground's `footing(pos, yaw, me, grounded)` is where the body `me` standing at `pos` is now that the
// shape under it has moved, among the shapes whose rows carry `was` (found once with the rest, never
// every shape's row a call): shapes3d's `carried`, by how far the floor the body stood on has moved since
// it was last carried. Undefined on any other ground, so a body on the land or a still shape is left as
// it is.
import type { W } from '#engine/engine.ts'
import type { Behavior, Ground, Numbers } from '#plugins/walker/walker.sim.ts'
import { around, carried, corners, kept, land, words, type Kept } from './shapes3d.sim.ts'

// A top at the body's reach to the rounding of the sums, as walker's own step rule takes it.
const TOLERANCE = 1e-9

// A truth's shapes as walker reads them: what shapes3d keeps for walker (`kept`), and `crown`, the top
// over the middle of each one that stands in the way, worked out once for each thing kept.
type Standing = Kept & { crown: (number | undefined)[] }
const stood = new WeakMap<Kept, Standing>()

function standing(w: W): Standing {
  const k = kept(w, 'walker')
  let s = stood.get(k)
  if (!s) {
    const crown = k.placed.map((p, n) => (words[p.word].base ? words[p.word].top(p.shape[p.word], k.middles[n].x, k.middles[n].z) : undefined))
    stood.set(k, (s = { ...k, crown }))
  }
  return s
}

// Whether the shape at `n` reaches within r of (x, z), and is no plane.
const reaches = (s: Standing, n: number, x: number, z: number, r: number) => {
  const p = s.placed[n], known = words[p.word]
  return known.base !== undefined && known.gap(p.shape[p.word], x, z) <= r
}

export function fixed(w: W, x: number, z: number, r: number) {
  const s = standing(w)
  return around(s, x, z, r).filter(n => reaches(s, n, x, z, r)).map(n => s.placed[n].shape)
}

export const behaviors = (): Record<string, Behavior> => ({ box: b => ({ points: corners(b), round: 0 }) })

export function ground(w: W, feet: number, k: Pick<Numbers, 'step' | 'height'>): Ground {
  const reach = feet + k.step + TOLERANCE, head = feet + k.height
  const under = land(w)
  const s = standing(w)
  // Whether the shape at `n` stands in the way of this body: its top, the same over all of it, past its
  // reach, and its underside under its head.
  const wall = (n: number) => {
    const p = s.placed[n]
    return words[p.word].base!(p.shape[p.word]) < head && s.crown[n]! > reach
  }
  return {
    height(x, z) {
      let y = under(w, x, z)
      for (const n of around(s, x, z, 0)) {
        const p = s.placed[n]
        const t = words[p.word].top(p.shape[p.word], x, z)
        if (t !== undefined && t <= reach && t > y) y = t
      }
      return y
    },
    solids: (x, z, r) => around(s, x, z, r).filter(n => reaches(s, n, x, z, r) && wall(n)).map(n => s.placed[n].shape),
    // The undersides at or over its head of the shapes reaching within r, the lowest of them.
    roof(x, z, r) {
      let low = Infinity
      for (const n of around(s, x, z, r)) {
        if (!reaches(s, n, x, z, r)) continue
        const p = s.placed[n]
        const b = words[p.word].base!(p.shape[p.word])
        if (b >= head - TOLERANCE) low = Math.min(low, b)
      }
      return low
    },
    footing: (pos, yaw, me, grounded) => carried(w, s.movers.map(n => s.placed[n]), me, pos, yaw, k.step, grounded),
  }
}
