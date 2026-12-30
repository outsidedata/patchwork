// rpg3d: a role-playing game's systems, after five games' (core issue #67), each a file of this folder reading its own
// file of the game's, a loader `json` entry the scene names under `world.rpg3d`:
//   place       `rpg3d.sim.ts` (this file): the place's population and the rules it plays by, below
//   gas3d       `rpg3d.gas3d.ts`: attributes, effects, tags and abilities, after Unreal's Gameplay Ability System
//   classes     `rpg3d.classes.ts`; vendor, crafting, enchanting, quests, loot, smartai: `rpg3d.<word>.ts`, after
//               TrinityCore's records
//   inventory, equipment, and the quick bar (`rpg3d.quickbar.ts`, its numbers on the `player` prefab): after Lyra's
//   talk        `rpg3d.talk.ts`, after Left 4 Dead's dialogue rules
//   beats       `rpg3d.beats.ts`: points of the story a place can start at
// What has happened is `rpg3d.facts.ts`, after The Witcher 3's FactsDB, kept on rows. `cueUp` is how far over a body's
// feet its cues are drawn. The seat's `player` rule is `rpg3d.hero.ts`'s `hero`; a fighting kind's is `mob` here,
// over the rule it is handed (npc3d's `npc`). Its page half, `rpg3d.plugin.ts`, draws the cues, the hud and the
// lineup. What it takes from other plugins comes through `world.rpg3d.mods` (`rpg3d.mods.ts`); it delivers to
// npc3d (`rpg3d.npc3d.ts`, `hunt`), hitscan3d (`rpg3d.hitscan3d.ts`, `bodies`) and kinematics3d
// (`rpg3d.kinematics3d.ts`, `states`).
//
// The place. Its file is the loader `json` entry the scene names in `world.rpg3d.place`:
//   landmarks   the loader `json` entry of the place's crowd file, what the place's solvers wrote out, whose
//               `landmarks` `{ <name>: { at, yaw, class?, record? } }` an identity names: where each nav point
//               stands, the way one there faces, and the class and the record the place's override strings gave it
//               (`composing_a_world.md`).
//   facts       `{ <name>: number }`: the place's facts as the place starts, written on the `factsdb` row
//               (`rpg3d.facts.ts`) on the first step.
//   placements  `[{ at, respawn?, when? }]`: one person, by their identity (`at`). They are brought in as one row of
//               their class's kind, standing at their landmark and facing its way, their row's `record` their record
//               (null for a class with none). A person gone is brought in again `respawn` seconds after they went,
//               never without `respawn`. With `when`, a factsdb condition (`holds`, read on the place's facts), they
//               are brought in, first or again, only while it holds; a row standing stays when it stops holding (a
//               boss's body lies its time out after its death writes the fact that keeps it from rising).
//   zones       `[{ name, at, radius, set, when? }]`: a circle across the ground of `radius` metres round `at`. Each
//               time a `player` row comes into it while its `when` holds (on the place's facts; always without one),
//               each fact of `set` `{ <name>: number }` is written (factsdb's `write`: on that player's facts, or the
//               place's for a name `world.` starts).
//   start       an identity: the nav place the player starts at, which the bake marks in the place's override strings
//               (`create_overrides.ts`, `<start>.world3d_playerStart`) for world3d's `playerStart`.
// An identity is a person's key chain as the place's override strings write it (`smithy 1.smith 1`); the crowd file
// names their landmark by the same names (`smithy 1/smith 1`). An `at` is [x, y, z] or an identity. Every class is a kind of the game's own, its rule a
// one-line file handing out one of this file's rules (`zombie.sim.ts`: `export const zombie = mob`), with its own
// definition and its own prefab. The `rpg3d` row, one `actors` entry, does all of it, writing `pos`, `yaw` and
// `record` over each kind's prefab. What it keeps from step to step is on its row:
//   started     whether the starting facts are written;
//   time        seconds since the place started;
//   present     `{ <placement index>: row id }`, each placement's row while it stands;
//   due         `{ <placement index>: seconds }`, the time each person gone is due back, or null for one who is not
//               brought in again; a person never yet brought in has none;
//   inside      `{ <zone name>: player row ids }`, the players in each zone as the last step left them.
//
// `mob` is the rule of every kind that fights: npc3d's `npc` (`plugins/npc3d`), on the body its definition names,
// seeing, noticing and choosing by its definition, with gas3d's (`rpg3d.gas3d.ts`) laid over it:
//   - its row's `gas` started on its first step from its definition's `attributes`, and stepped every step;
//   - its `hit` act gas3d's: handed a hitscan3d `Struck` naming the `ability` that struck it and the row it was `by`,
//     gas3d puts that ability's effects on it, and while its health is over 0 it plays its definition's `hit.clip`
//     once through from `hit.from` seconds in, past the clip's still start; only rules strike, so a seat's `hit`
//     changes nothing;
//   - its `hit` handed a melee3d `Blow` (what a `touch` ability of the striker's hit) puts on it the effects that ability
//     gives for the clip that struck; and in a scene whose `world.rpg3d.mods` names fight3d's `wound`, it is that too, its
//     damage the health they took: the mob is frozen, shoved, bleeds and is bent, and a blow big
//     enough lays it down, its definition's `floored` key started (`rpg3d.npc3d.ts`) until it is up again. Each step it
//     runs at fight3d's `freeze` share of the time, then is carried by its shove and its springs are stepped. Killed
//     lying, or by the blow that lays it down, it starts its definition's `diesDown` key in place of `dies`;
//   - it keeps who struck it last, `struckBy` `{ id, kind }`, or null;
//   - the step its health reaches 0, by a strike or by an effect on it (a burn), it is `dead`, the kill is written to
//     the facts of the row that struck it last and the place's (`rpg3d.facts.ts`'s `kill`: `killed.<kind>` up by
//     1), the kill counted for that row's quests (`rpg3d.quests.ts`'s `credit`), its definition's `loot` table is rolled (`rpg3d.loot.ts`) and what drops added to that row's inventory when
//     it carries one (`rpg3d.inventory.ts`), its gold as the item `gold`, and it starts its definition's `dies` key (npc3d's `die`: its death clip held, and the row ended after the
//     key's `for`).
// What it does when it has noticed its prey is rpg3d's npc3d behaviour `hunt` (`rpg3d.npc3d.ts`).
//
// Its mod for hitscan3d, `rpg3d.hitscan3d.ts`, hands hitscan3d every placed kind's rows as bodies; its mod for npc3d,
// `rpg3d.npc3d.ts`, delivers `hunt`; its page half, `rpg3d.plugin.ts`, is what shipped loads so they are found.
import type { Kind, Row, W } from '#engine/engine.ts'
import type { Wire } from '#engine/browser.ts'
import type { Struck } from '#plugins/hitscan3d/hitscan3d.sim.ts'
import { def, json } from '#plugins/loader/loader.sim.ts'
import type { Blow } from '#plugins/melee3d/melee3d.sim.ts'
import { brawls, take } from './rpg3d.mods.ts'
import { receive, start, step, touched, value } from './rpg3d.gas3d.ts'
import { holds, kill, set, world, write } from './rpg3d.facts.ts'
import * as math from '#plugins/math/math.sim.ts'
import { roll } from './rpg3d.loot.ts'
import { addDefinition } from './rpg3d.inventory.ts'
import { credit } from './rpg3d.quests.ts'

export type At = number[] | string
export type Placement = { kind: string; record?: string; at: string; respawn?: number; when?: string }
export type Zone = { name: string; at: At; radius: number; set: Record<string, number>; when?: string }
export type File = {
  landmarks: string
  facts: Record<string, number>
  placements: Placement[]
  zones: Zone[]
  start: string
}
type Landmark = { at: number[]; yaw: number; class?: string; record?: string }
export type Person = { kind: string; record: string | null; at: number[]; yaw: number }

export const fileOf = (from: W | Wire): File => json(from, ('find' in from ? from.world : from.scene.world!).rpg3d.place)

// The landmark an identity names: the crowd file's, by the same names.
function landmark(w: W | Wire, identity: string): Landmark {
  const l = (json(w, fileOf(w).landmarks).landmarks as Record<string, Landmark>)[identity.split('.').join('/')]
  if (!l) throw new Error(`rpg3d: ${identity} names nobody in ${fileOf(w).landmarks}`)
  return l
}

// Where an `at` stands and the way it faces: [x, y, z] as it is, an identity where its landmark is.
export function where(w: W | Wire, at: At): { at: number[]; yaw: number } {
  if (typeof at !== 'string') return { at: [...at], yaw: 0 }
  const l = landmark(w, at)
  return { at: [...l.at], yaw: l.yaw }
}

// The person of that identity, as the solver wrote them out: the kind their class is, their record, where they stand
// and the way they face.
export function person(w: W | Wire, identity: string): Person {
  const l = landmark(w, identity)
  if (l.class === undefined) throw new Error(`rpg3d: ${identity} has no class in ${fileOf(w).landmarks}`)
  return { kind: l.class, record: l.record ?? null, at: [...l.at], yaw: l.yaw }
}

// The kinds the place's placements are brought in as.
export const kindsOf = (w: W): string[] => [...new Set(fileOf(w).placements.map(p => person(w, p.at).kind))]

const when = (w: W, c: string | undefined) => c === undefined || holds(w, world(w), c)
const standing = (w: W, kind: string, id: number) => w.all(kind).some(r => r.id === id)

function place(me: Row, w: W) {
  const now = me.data.time as number
  const present: Record<string, number> = { ...me.data.present }
  const due: Record<string, number | null> = { ...me.data.due }
  fileOf(w).placements.forEach((p, i) => {
    const who = person(w, p.at)
    if (present[i] !== undefined && !standing(w, who.kind, present[i])) {
      delete present[i]
      due[i] = p.respawn === undefined ? null : now + p.respawn
    }
    if (present[i] !== undefined || !when(w, p.when)) return
    const back = due[i]
    if (back === null || (back !== undefined && back > now)) return
    present[i] = w.spawn(who.kind, { pos: who.at, yaw: who.yaw, record: who.record }).id
    delete due[i]
  })
  me.data.present = present
  me.data.due = due
}

function zones(me: Row, w: W) {
  const players = w.all('player')
  const inside: Record<string, number[]> = {}
  for (const z of fileOf(w).zones) {
    const c = where(w, z.at).at
    const was: number[] = me.data.inside[z.name] ?? []
    inside[z.name] = []
    for (const p of players) {
      const [x, , zz] = p.data.pos as number[]
      if (math.hypot(x - c[0], zz - c[2]) > z.radius) continue
      inside[z.name].push(p.id)
      if (was.includes(p.id) || !when(w, z.when)) continue
      for (const [name, value] of Object.entries(z.set)) write(w, p, name, value)
    }
  }
  me.data.inside = inside
}

export const rpg3d: Kind = {
  tick(me, dt, w) {
    if (!me.data.started) {
      me.data.started = true
      for (const [name, value] of Object.entries(fileOf(w).facts)) set(world(w), name, value)
    }
    me.data.time += dt
    zones(me, w)
    place(me, w)
  },
}

// The step its health reaches 0: `dead`, the kill written (factsdb's `kill`, to the facts of the row that struck it
// last while that row is there, and the place's), and its definition's `dies` key started.
function dies(me: Row, w: W) {
  const d = me.data
  if (d.dead || value(w, me, 'health') > 0) return
  d.dead = true
  d.casting = null
  const killer = d.struckBy === null ? undefined : w.all(d.struckBy.kind).find(r => r.id === d.struckBy.id)
  kill(w, killer, me.kind)
  if (killer?.data.factsdb) credit(w, killer, me.kind)
  const k = def(w, me.kind)
  if (k.loot !== undefined && killer?.data.inventory) {
    const drop = roll(w, k.loot)
    if (drop.gold > 0) addDefinition(w, killer, 'gold', drop.gold)
    for (const i of drop.items) addDefinition(w, killer, i.item, i.count)
  }
  // Killed on the ground, or by the blow that throws it there, it stays as it lies.
  const lying = brawls(w.world) && d.down > 0
  if (brawls(w.world)) {
    d.down = 0
    d.fell = ''
  }
  w.call(me, 'force', -1, lying ? k.diesDown : k.dies)
}

// Struck by a melee3d blow (the header): the effects the striker's ability gives for the clip that hit it, then, in a
// scene with fight3d, its `wound` by the health they took.
function wounded(me: Row, w: W, blow: Blow) {
  const d = me.data
  const by = w.get(blow.by)
  if (by.data.casting === null) return
  d.struckBy = { id: by.id, kind: by.kind }
  const was = value(w, me, 'health')
  touched(w, me, by.data.casting, by.data.swing, by.id)
  if (brawls(w.world)) take(w.world, 'wound')(w, me, { ...blow, damage: was - value(w, me, 'health') })
  if (value(w, me, 'health') <= 0) return dies(me, w)
  if (brawls(w.world) && d.down > 0) return w.call(me, 'force', -1, def(w, me.kind).floored)
  flinches(me, w)
}

// Its definition's `hit` clip played, but by a body on the ground or getting up.
function flinches(me: Row, w: W) {
  if (brawls(w.world) && me.data.fell !== '') return
  const k = def(w, me.kind)
  take(w.world, 'play')(me, k.hit.clip)
  me.data.clipT = k.hit.from
}

export const mob = (npc: Kind): Kind => ({
  tick(me, dt, w) {
    const d = me.data
    if (!d.gas) start(w, me, def(w, me.kind).attributes)
    step(w, me, dt)
    dies(me, w)
    if (!brawls(w.world)) return npc.tick!(me, dt, w)
    // Frozen by a blow, everything it does runs at the freeze's pace; then its shove and its springs.
    const played = dt * take(w.world, 'freeze')(w, me, dt)
    npc.tick!(me, played, w)
    take(w.world, 'shoved')(w, me, played)
    take(w.world, 'settle')(w, me, played)
  },
  acts: {
    ...npc.acts,
    hit(me, w, seat, struck: unknown) {
      const d = me.data
      if (seat >= 0 || d.dead || !d.gas) return
      if ((struck as Blow).what === 'blade') return wounded(me, w, struck as Blow)
      const s = struck as Struck
      if (typeof s.ability !== 'string') return
      d.struckBy = { id: s.by, kind: w.get(s.by).kind }
      receive(w, me, s.ability, s.by)
      if (value(w, me, 'health') <= 0) return dies(me, w)
      flinches(me, w)
    },
  },
})
