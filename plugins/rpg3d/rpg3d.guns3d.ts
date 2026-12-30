// rpg3d's mod for guns3d (`world.guns3d.mods.behaviors: [..., 'rpg3d']`, `addons/scenemanager`'s mods), the server's:
// the word that makes a gun's rounds an rpg3d ability's.
//   ability  a trigger word and an after word, `{}` each. The holder's row carries `firing`, the gas3d ability whose
//            rounds are going, or null (`rpg3d.hero.ts`, Guns). As the trigger: a press lets go as many rounds as that
//            ability's delivery gives (`{ gun: { rounds } }`, `rpg3d.gas3d.ts`), and none while the row fires none;
//            its one mode is `ability`, and it shows no clip. As an after word: the body a round met is struck with
//            that ability (hitscan3d's `strike`, through `world.rpg3d.mods.strike`: its `hit` act handed a `Struck`
//            naming the ability and the holder), so what a round takes is the ability's effects'; the gun's own
//            `damage` in the sheet is 0.
import type { Behavior, Ctx, Hit, Line } from '#plugins/guns3d/guns3d.sim.ts'
import { abilityOf } from './rpg3d.gas3d.ts'
import { take } from './rpg3d.mods.ts'

// The rounds a press of the ability the holder fires lets go.
function roundsOf(c: Ctx): number {
  const name: string = c.me.data.firing
  const delivery = abilityOf(c.w, name).delivery
  if (!('gun' in delivery)) throw new Error(`rpg3d: the ${c.me.kind} ${c.me.id} fires ${name} from the gun ${c.name}, and that ability is not delivered by a gun`)
  return delivery.gun.rounds
}

const ability: Behavior = {
  wants: (c: Ctx) => c.gun.held && c.me.data.firing !== null && c.gun.pressed < roundsOf(c),
  first: () => 'ability',
  next: () => undefined,
  shown: () => [],
  shot(c: Ctx, line: Line, hit: Hit | undefined) {
    const name = c.me.data.firing
    if (name === null || hit?.id === undefined) return
    take(c.w.world, 'strike')(c.w, c.w.get(hit.id), { damage: 0, by: c.me.id, ability: name, part: null, point: hit.point, dir: line.dir, what: 'body' })
  },
}

export const behaviors = () => ({ ability })
