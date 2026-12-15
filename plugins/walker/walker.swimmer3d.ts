// walker's mod for swimmer3d (`addons/scenemanager`'s mods). A scene with
// `world.swimmer3d.mods: { wade: 'walker', walk: 'walker' }` has swimmer3d's `move` walk a row that walker has
// numbers for on land, and swim it once the water ahead of it is deeper than its wade.
//
// `wade(w, me)` is the `wade` of the walker kind the row walks as (its `as`, else its own kind), the deepest
// water it walks into, or undefined when `world.walker.kinds` has no entry for it, which swimmer3d swims
// everywhere. `walk(w, me, dt)` is one step of walker's `walk` on the ground walker's own mods make
// (`groundOf`).
import type { Row, W } from '#engine/engine.ts'
import { groundOf, kindOf, walk as step, type Numbers } from './walker.sim.ts'

export const wade = (w: W, me: Row): number | undefined =>
  (w.world.walker?.kinds as Record<string, Numbers> | undefined)?.[kindOf(me)]?.wade

export const walk = (w: W, me: Row, dt: number): void => step(me, w, dt, groundOf(w))
