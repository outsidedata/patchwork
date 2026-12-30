// classes: a part of rpg3d (`rpg3d.sim.ts`), what a player starts as, after World of Warcraft's classes as the TrinityCore
// server keeps them: a class's base stats (`player_classlevelstats`), the spells it starts knowing
// (`playercreateinfo_spell`) and the items it starts with (`playercreateinfo_item`), given on the character's making
// (core issue #67). This file is its server half; it has no page half. Its file is a loader `json` entry the scene
// names in `world.rpg3d.classes`:
//   classes  `{ <class>: { name, about, attributes, effects, abilities, items, weapons, melee, bow, gun, look } }`:
//              name, about  what the class is called, and the line that says what it does, shown when one is picked
//              attributes   its gas3d attributes' bases (`rpg3d.gas3d.ts`)
//              effects      gas3d effects on it from the start (its mana regeneration)
//              abilities    the gas3d abilities it knows, each played by its `press` key
//              items        `[{ item, count }]`: inventory items it starts with (`rpg3d.inventory.ts`); each that is
//                           equippable is equipped, a weapon on the first slot of the quick bar and held, any other worn
//              weapons      the motion3d stances its draw key draws (`swordshield`, `magic`), the first drawn at once;
//                           none for a class that fights bare-handed, by the unarmed moves
//              melee        for a class with an ability delivered by `touch`, else left out: the weapon of melee3d's weapons
//                           file it fights with, its row's `melee`, `{ name }`
//              bow          for a class that shoots a bow of archer3d's, else left out (`rpg3d.hero.ts`, Bows): `{ name, as,
//                           view }`: `name` the bow of the archery file; `as` the motion3d kind its body is played as,
//                           which hangs that bow; and `view` what its look starts from
//              gun          for a class that fights with a gun of guns3d's, else left out (`rpg3d.hero.ts`, Guns):
//                           `{ name, stance, reload, raise, view, carries: { stand, aim, run } }`: `name` the gun of
//                           the scene's guns3d sheet it holds from the pick; `stance` the motion3d activity its body
//                           plays with the gun in its hands; `reload` the key that reloads it; `raise` seconds a gun
//                           that has fired is kept up before it is run with; `view` `{ pitch, dist, side }`, laid over
//                           its look as the class is picked, the camera over its shoulder; `carries` the roles of the
//                           gun's moves it is held in standing, with the guard held and running
//              look         `{ model, clip, prop: { model, bone, at, turn } }`: how it stands on the class screen
//                           (`rpg3d.lineup.ts`), its body's loader model, the clip it plays there and the weapon in its
//                           hand, `prop`, which a class with none leaves out
// A player's class is its row's `class`, null until one is picked; until then it has no `gas` and does nothing.
//   classOf(from, name)        the file's class of that name.
//   classesOf(from)            the file's classes.
//   make(w, me, name)          the class given to the row: its attributes and effects started, its items added and
//                              equipped, its first weapon its `weapon`, its gun its row's `gun`, `{ name }`, and its
//                              gun's `view` its look. Throws on a class the file has not got.
import type { Row, W } from '#engine/engine.ts'
import type { Wire } from '#engine/browser.ts'
import { json } from '#plugins/loader/loader.sim.ts'
import { start } from './rpg3d.gas3d.ts'
import { addDefinition, fragment } from './rpg3d.inventory.ts'
import { equip } from './rpg3d.equipment.ts'
import { addToSlot, setActive } from './rpg3d.quickbar.ts'

export type Class = {
  name: string
  about: string
  attributes: Record<string, number>
  effects: string[]
  abilities: string[]
  items: { item: string; count: number }[]
  weapons: string[]
  melee?: string
  bow?: { name: string; as: string; view: { pitch: number; dist: number; side: number } }
  gun?: { name: string; stance: string; reload: string; raise: number; view: { pitch: number; dist: number; side: number }; carries: { stand: string; aim: string; run: string } }
  look: { model: string; clip: string; prop?: { model: string; bone: string; at: number[]; turn: number[] } }
}

export const classesOf = (from: W | Wire): Record<string, Class> => json(from, ('find' in from ? from.world : from.scene.world!).rpg3d.classes).classes

export function classOf(from: W | Wire, name: string): Class {
  const c = classesOf(from)[name]
  if (!c) throw new Error(`classes: the file has no class ${name}`)
  return c
}

export function make(w: W, me: Row, name: string) {
  const c = classOf(w, name)
  me.data.class = name
  start(w, me, c.attributes, c.effects)
  for (const g of c.items) {
    const i = addDefinition(w, me, g.item, g.count)
    const e = fragment(w, g.item, 'equippable')
    if (!e) continue
    if (e.class === 'weapon' && me.data.quickbar.slots[0] === null) {
      addToSlot(w, me, 0, i.id)
      setActive(w, me, 0)
    } else equip(w, me, e.equipment, i.id)
  }
  me.data.weapon = c.weapons[0] ?? ''
  if (c.melee) me.data.melee = { name: c.melee }
  if (c.bow) {
    me.data.bow = { name: c.bow.name }
    me.data.as = c.bow.as
    me.data.look = { ...me.data.look, ...c.bow.view }
  }
  if (!c.gun) return
  me.data.gun = { name: c.gun.name }
  me.data.look = { ...me.data.look, ...c.gun.view }
}
