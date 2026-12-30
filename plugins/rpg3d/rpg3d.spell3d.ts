// rpg3d's mod for spell3d (`world.spell3d.mods: { aim: 'rpg3d', worn: 'rpg3d' }`). `aim`, the server's: a hero's spell is aimed at the body the seat has
// targeted, or else the nearest living one in front, within the spell's range, its definition's `cast.aimUp` metres over its
// feet; at nothing where there is none, and no bolt leaves.
//
// `worn`, the page's, is every spell on a body now: a body has on it the spell of each ability delivered by one (gas3d's `delivery`
// `{ spell }`) that puts on it an effect still active, so what the abilities file makes last, the spell's `linger` is drawn for.
import type { Row, W } from '#engine/engine.ts'
import type { Plugins } from '#engine/browser.ts'
import type { Aim } from '#plugins/spell3d/spell3d.sim.ts'
import type { Worn } from '#plugins/spell3d/spell3d.plugin.ts'
import { def } from '#plugins/loader/loader.sim.ts'
import { fileOf, type Active } from './rpg3d.gas3d.ts'
import { nearestAhead, targetOf } from './rpg3d.hero.ts'

export function aim(w: W, me: Row, range: number): Aim | null {
  const at: number[] | undefined = (targetOf(me, w, range) ?? nearestAhead(me, w, range))?.data.pos
  return at ? { at: [at[0], at[1] + def(w, me.kind).cast.aimUp, at[2]] } : null
}

export const worn: Worn = (plugins: Plugins) => {
  const spells = Object.values(fileOf(plugins.wire).abilities).flatMap(a => ('spell' in a.delivery ? [{ spell: a.delivery.spell, effects: a.effects }] : []))
  return plugins.wire.rows.flatMap((r: Row) => ((r.data.gas?.active ?? []) as Active[]).flatMap(({ effect }) => spells.filter(s => s.effects.includes(effect)).map(({ spell }) => ({ id: r.id, spell }))))
}
