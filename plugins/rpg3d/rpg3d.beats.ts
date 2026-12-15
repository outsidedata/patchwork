// beats: a part of rpg3d (`rpg3d.sim.ts`), points of the story laid over a fresh place so it plays from there at once, for the
// dev page (`dev.html`'s `beats` folder), which calls it from the `factsdb` row's `before`, the page's copy of the kind
// wrapped for it. Nothing in the game calls it. This file is its server half; it has no page half. Its file is a loader
// `json` entry the scene names in `world.rpg3d.beats`:
//   beats  `{ <name>: beat }`:
//     about    what the beat is, shown beside its name
//     class    the class the seat plays, made as picking it makes it (classes' `make`, its items given and held), with
//              nothing played after it
//     at, off  where the seat stands: `at` an identity or [x, y, z] as rpg3d's place file takes one; with `off`, that
//              many metres out the way the landmark faces, turned back to face it (`stand`, below)
//     health   the seat's health, a percent of its most
//     facts    `{ <name>: number }`, factsdb's: written with factsdb's `write`, the place's for a name `world.` starts,
//              the seat's for any other (its quests' status and kills, what it has heard, the recipes it knows)
//     items    `[{ item, count, enchant?, hold?, wear? }]`, inventory items added to what the class gave: `enchant` an
//              enchant of the enchanting file put on it, `hold` put on the quick bar's first slot and held (what was
//              there kept in the bags), `wear` equipped
//     things   `{ <identity>: { health?, phase?, done? } }`: a person the place file places, once rpg3d has brought
//              them in: their health a percent of their most, and their SmartAI script's phase and the `once` rows it
//              has run (`rpg3d.smartai.ts`), so a fight starts there
// The place's facts are laid on the first step it is called, which the dev page makes the place's first, so rpg3d
// brings in only who the facts let it; the seat, the step it first stands on its start; each thing, the step after
// rpg3d brings it in, once its gas has started.
//   laying(name, klass?)       a step's work, `(w) => boolean`, called each step till it says the beat of that name is
//                              all laid; `klass` plays it as that class in place of its own. Throws on a beat the file
//                              has not got.
//   stand(w, me, point, yaw)   the seat's body stood on the ground at the point as a start stands it (kinematics3d's
//                              `nearest`), facing `yaw`, its look along it: its `pos` and motion3d's place on the
//                              triangles (`along`) both moved, since motion3d places the body from that place each step.
//   beatsOf(from)              the file's beats.
import type { Row, W } from '#engine/engine.ts'
import type { Wire } from '#engine/browser.ts'
import { json } from '#plugins/loader/loader.sim.ts'
import * as math from '#plugins/math/math.sim.ts'
import { take } from './rpg3d.mods.ts'
import { set, world, write } from './rpg3d.facts.ts'
import { make } from './rpg3d.classes.ts'
import { addDefinition, enchantInstance, fragment } from './rpg3d.inventory.ts'
import { equip } from './rpg3d.equipment.ts'
import { addToSlot, removeFromSlot, setActive } from './rpg3d.quickbar.ts'
import { enchantsOf } from './rpg3d.enchanting.ts'
import { value } from './rpg3d.gas3d.ts'
import { fileOf, where, type At } from './rpg3d.sim.ts'

export type Item = { item: string; count: number; enchant?: string; hold?: boolean; wear?: boolean }
export type Thing = { health?: number; phase?: number; done?: number[] }
export type Beat = {
  about: string
  class: string
  at: At
  off?: number
  health?: number
  facts?: Record<string, number>
  items?: Item[]
  things?: Record<string, Thing>
}

const WORLD = 'world.'

export const beatsOf = (from: W | Wire): Record<string, Beat> => json(from, ('find' in from ? from.world : from.scene.world!).rpg3d.beats).beats

function beatOf(w: W, name: string): Beat {
  const b = beatsOf(w)[name]
  if (!b) throw new Error(`beats: the file has no beat ${name}: ${Object.keys(beatsOf(w)).join(', ')}`)
  return b
}

// Health set to a percent of the row's most.
const hurt = (w: W, row: Row, percent: number) => {
  row.data.gas = { ...row.data.gas, base: { ...row.data.gas.base, health: (percent / 100) * value(w, row, 'maxHealth') } }
}

export function stand(w: W, me: Row, point: number[], yaw: number) {
  const d = me.data
  const place = take(w.world, 'nearest')(w, { triangles: {} }, point, me)
  d.pos = structuredClone(place)
  if (d.along !== null) d.along = place
  d.vel = [0, 0, 0]
  d.yaw = yaw
  d.look = { ...d.look, yaw }
}

function seat(w: W, me: Row, beat: Beat, klass: string) {
  make(w, me, klass)
  me.data.waiting = { key: 'draw', age: 0 }
  for (const [name, n] of Object.entries(beat.facts ?? {})) if (!name.startsWith(WORLD)) write(w, me, name, n)
  for (const i of beat.items ?? []) {
    const made = addDefinition(w, me, i.item, i.count)
    if (i.enchant !== undefined) {
      const e = enchantsOf(w)[i.enchant]
      if (!e) throw new Error(`beats: the enchanting file has no enchant ${i.enchant}`)
      enchantInstance(me, made.id, { name: i.enchant, abilitySet: e.abilitySet })
    }
    const e = fragment(w, i.item, 'equippable')
    if ((i.hold || i.wear) && !e) throw new Error(`beats: ${i.item} is not equippable`)
    if (i.hold) {
      removeFromSlot(w, me, 0)
      addToSlot(w, me, 0, made.id)
      setActive(w, me, 0)
    } else if (i.wear) equip(w, me, e.equipment, made.id)
  }
  if (beat.health !== undefined) hurt(w, me, beat.health)
  const { at, yaw } = where(w, beat.at)
  const off = beat.off ?? 0
  const x = at[0] + off * math.sin(yaw), z = at[2] + off * math.cos(yaw)
  stand(w, me, [x, at[1], z], off > 0 ? math.atan2(at[0] - x, at[2] - z) : yaw)
}

function thing(w: W, row: Row, t: Thing) {
  if (t.health !== undefined) hurt(w, row, t.health)
  if (t.phase !== undefined || t.done !== undefined) {
    if (!row.data.script) throw new Error(`beats: ${row.kind} ${row.id} runs no SmartAI script`)
    const health = (value(w, row, 'health') / value(w, row, 'maxHealth')) * 100
    row.data.script = { ...row.data.script, phase: t.phase ?? row.data.script.phase, done: t.done ?? row.data.script.done, health }
  }
}

export function laying(name: string, klass?: string): (w: W) => boolean {
  let beat: Beat | undefined
  let seated = false
  let left = new Map<string, Thing>()
  return w => {
    if (!beat) {
      beat = beatOf(w, name)
      left = new Map(Object.entries(beat.things ?? {}))
      for (const [f, n] of Object.entries(beat.facts ?? {})) if (f.startsWith(WORLD)) set(world(w), f.slice(WORLD.length), n)
    }
    if (!seated) {
      const me = w.all('player').find(p => p.data.stood)
      if (me) {
        seat(w, me, beat, klass ?? beat.class)
        seated = true
      }
    }
    const placements = fileOf(w).placements
    const present = w.find('rpg3d').data.present as Record<string, number>
    for (const [identity, t] of left) {
      const i = placements.findIndex(p => p.at === identity)
      if (i < 0) throw new Error(`beats: the place file places nobody at ${identity}`)
      const id = present[i]
      const row = id === undefined ? undefined : w.all(placements[i].kind).find(r => r.id === id)
      if (!row?.data.gas) continue
      thing(w, row, t)
      left.delete(identity)
    }
    return seated && left.size === 0
  }
}
