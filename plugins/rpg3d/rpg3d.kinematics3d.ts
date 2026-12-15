// rpg3d's mod for kinematics3d (`world.kinematics3d.mods.states: ['rpg3d']`), lifted from demo_motion3d's yard: the
// hero's own state words, which a move's `when` in the X Bot's motion3d file names.
//   fast   the run key held (the `player` row's `fast`)
//   guard  the guard key held (its `guard`): a stance blocks, or strafes facing the way the camera looks
//   near   a space offers the body an activity (motion3d's `offered`), so the use key uses it and does not roll
//   armed  a weapon's stance is up: the upper half holds one of its class's `weapons` (`rpg3d.classes.ts`), or its
//          aim (the definition's `aimOf`), so the legs play that stance's own moves and not the unarmed walk's
import type { Row, W } from '#engine/engine.ts'
import { def } from '#plugins/loader/loader.sim.ts'
import { classOf } from './rpg3d.classes.ts'

export const states = () => ({
  fast: (me: Row) => me.data.fast === true,
  guard: (me: Row) => me.data.guard === true,
  near: (me: Row) => Array.isArray(me.data.offered) && me.data.offered.length > 0,
  armed: (me: Row, w: W) => {
    const u = me.data.upperMotion
    if (typeof u !== 'string' || typeof me.data.class !== 'string') return false
    return classOf(w, me.data.class).weapons.includes(u) || Object.values((def(w, me.kind).aimOf ?? {}) as Record<string, string>).includes(u)
  },
})
