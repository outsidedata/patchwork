// rpg3d's mod for archer3d (`world.archer3d.mods.loose: 'rpg3d'`), the server's: a hero's arrow is an ability's. `loose(w)` is what
// `world.rpg3d.mods.loose` flies arrows by, each let go doing no damage of its own and naming the ability its archer's row is
// `firing` (`rpg3d.hero.ts`, Bows), so what it does to the body it meets is that ability's effects.
import type { W } from '#engine/engine.ts'
import type { Loose } from '#plugins/archer3d/archer3d.sim.ts'
import { take } from './rpg3d.mods.ts'

export function loose(w: W): Loose {
  const by = take<(w: W, more?: Record<string, unknown>) => Loose>(w.world, 'loose')
  return {
    flights: by(w).flights,
    fire: arrow => by(w, { ability: w.get(arrow.from).data.firing }).fire({ ...arrow, damage: 0 }),
  }
}
