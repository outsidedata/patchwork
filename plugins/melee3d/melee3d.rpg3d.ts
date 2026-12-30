// melee3d's mod for rpg3d (`world.rpg3d.mods.swung: 'melee3d'`), the server's, for a scene with no fight3d: an ability delivered
// by `touch` landed by the hero's swing. Each body the swing meets has its `hit` act called with a `Blow`, once a swing, which
// takes and pushes nothing of its own: what it does is the ability's. In a scene with fight3d, `swung` is fight3d's
// (`fight3d.rpg3d.ts`), which lands the same swing and freezes, shoves and bends besides.
import type { Arg, Row, W } from '#engine/engine.ts'
import { swing, type Blow } from './melee3d.sim.ts'

export function swung(w: W, me: Row, dt: number) {
  const met = swing(w, me, dt)
  if (!met.length) return
  const struck: string[] = me.data.struck
  const landed = new Set(struck.slice(0, struck.length - met.length).map(key => Number(key.split(':')[0])))
  for (const c of met) {
    if (c.what !== 'limb' || landed.has(c.id)) continue
    landed.add(c.id)
    const blow: Blow = { what: 'blade', part: c.part, point: c.point, dir: c.dir, speed: c.speed, damage: 0, knock: 0, by: me.id }
    w.call(w.get(c.id), 'hit', -1, blow as unknown as Arg)
  }
}
