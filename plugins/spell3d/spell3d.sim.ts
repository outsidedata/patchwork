// spell3d: a body that casts spells, each told by its sheet as a run of beats. This is the rules' half: which spell a caster is
// casting, when it goes off, and who it reaches. The page's half (`spell3d.plugin.ts`) plays the beats. What a spell costs, who
// may cast it, who is a friend and how long one stays on someone are the game's.
//
// `world.spell3d`:
//   sheet  the spell file's `json` entry in the loader's catalogue, with `preload`
//   mods   `body`       `(w, me)` → `Body`, the caster's body (`motion3d.spell3d.ts`)
//          `aim`        `(w, me, range)` → `Aim` or null, what a spell is aimed at (`chasecamera3d.spell3d.ts`, `rpg3d.spell3d.ts`)
//          `bodies`     `(w)` → `{ id, pos }[]`, every body a spell can strike (`hitscan3d.spell3d.ts`)
//          `strike`     `(w, row, struck)`, a body struck: its `hit` act called (`hitscan3d.spell3d.ts`)
//          `friends`    `(w, me)` → `Friend[]`, everyone this caster can cast a `friend` spell on
//          `behaviors`  the plugins that deliver a word of delivery (below)
//          `hand`, `landed`, `ground` and `worn`, the page's
//
// The spell file, `{ spells: { <name>: spell } }`. A spell:
//   key     the key of the body's that plays it
//   damage  what it does to a body it strikes
//   story   its beats (below)
//   and one more field, the word of how it is delivered, with that word's numbers.
//
// A story is `{ cast: { <clip>: { gather, release } }, travel?, arrive?, linger? }`, the clips being those the key plays, each
// written out whole. Every one of them is a beat, and every beat is `{ seconds, on, cues }`:
//   gather   from the start of the clip. The spell goes off as its `seconds` are up
//   release  from then
//   travel   from then too, for a `friend` spell: it reaches them as its `seconds` are up
//   arrive   from the moment it reaches someone, or a bolt meets something
//   linger   from the end of `arrive`, for as long as the game says it is on them. Its `seconds` is "worn"
// The seconds are the sheet's. Nothing is timed by what is in the clip.
//   on    who its cues are on: `caster`, `target`, `path`, the way from the one to the other, or `point`, where a bolt met something
//   cues  `[{ effect, at, start, end? }]`: a particle3d effect, where on them, and its seconds in the beat, to the beat's end with no
//         `end`. A cue on `path` has `from` and `to`, places of the caster and the target, for `at`; one on `point` has none of them
// A place is a bone by its Mixamo name (`LeftHand`, `RightHand`, `Head`, `Spine2`), `BetweenHands` or `Feet`.
//
// Delivery is a table of words, each a function `(w, me, numbers, cast)` run once as the spell goes off:
//   ring    `{ radius }`: everybody within that many metres of the caster is struck
//   self    `{}`: the caster's `given` act is called
//   friend  `{ range, cone }`: the friend nearest the way the caster aims, within that many metres and degrees, has their `given`
//           act called once it has travelled to them
//   bolt    volley3d's (`volley3d.spell3d.ts`)
// `world.spell3d.mods.behaviors` lays more over these.
//
// A row is a caster while it carries `spell`, which its prefab starts as `{ "name": null, "motion": null, "clip": null, "t": 0, "with": {},
// "gone": 0, "last": null, "sent": [], "reached": [] }`:
//   name, motion, clip, t  the spell it is casting, or null, the motion and the clip of its body that cast it, and the seconds in
//   with                   what the rule asked to have carried to whoever it reaches
//   gone, last             how many have gone off, and the last, `{ name, clip }`
//   sent                   those on their way to a friend, `{ n, spell, to, left, struck }`
//   reached                who those gone off since this cast began have reached, `{ n, spell, on }`
//
// What a rule calls:
//   cast(me, w, name, more?)  the spell's key pressed; whether it played. `more` is carried to whoever it reaches
//   drop(me)                  the cast let go of
//   run(me, w, dt)            one step, after the body has been played. A body that plays another motion has dropped the spell
import type { Row, W } from '#engine/engine.ts'
import type { Wire } from '#engine/browser.ts'
import type { Struck } from '#plugins/hitscan3d/hitscan3d.sim.ts'
import { mod, modsOf } from '#addons/scenemanager/scenemanager.addon.ts'
import { json } from '#plugins/loader/loader.sim.ts'
import * as math from '#plugins/math/math.sim.ts'

export type Cue = { effect: string; at: string; from: string; to: string; start: number; end?: number }
export type Beat = { seconds: number | 'worn'; on: 'caster' | 'target' | 'path' | 'point'; cues: Cue[] }
export type Story = { cast: Record<string, { gather: Beat; release: Beat }>; travel?: Beat; arrive?: Beat; linger?: Beat }
export type Spell = { key: string; damage: number; story: Story; [word: string]: unknown }
export type Given = Pick<Struck, 'damage' | 'by'> & Record<string, unknown>
export type Now = {
  name: string | null; motion: string | null; clip: string | null; t: number; with: Record<string, unknown>; gone: number
  last: { name: string; clip: string } | null
  sent: { n: number; spell: string; to: number; left: number; struck: Given }[]
  reached: { n: number; spell: string; on: number[] }[]
}
// The caster's body: its feet, the way it faces, the motion and the clip it plays and the seconds into it, and `press(key)`,
// whether that key played.
export type Body = { pos: number[]; yaw: number; motion: string; clip: string; t: number; press(key: string): boolean }
export type Friend = { id: number; at: number[] }
export type Aim = { from: number[]; dir: number[] } | { at: number[] }
// A spell going off: the caster's body, the count of it, what it is aimed at, what whoever it reaches is handed, `reach(ids)`,
// who it has reached, and `send(id)`, who it is on its way to.
export type Cast = { body: Body; n: number; aim(range: number): Aim | null; struck: Given; reach(ids: number[]): void; send(id: number): void }
export type Delivery = (w: W, me: Row, numbers: any, cast: Cast) => void

function asked<F extends (...args: any[]) => any>(w: W, name: string): F {
  const f = mod<F>(w.world, 'spell3d', name)
  if (!f) throw new Error(`spell3d: the scene names no world.spell3d.mods.${name}`)
  return f
}
const bodyOf = (w: W, me: Row): Body => asked(w, 'body')(w, me)
const friendsOf = (w: W, me: Row): Friend[] => asked(w, 'friends')(w, me)

const give = (w: W, row: Row, struck: Given) =>
  w.call(row, 'given', -1, { ...struck, part: null, point: [...row.data.pos], dir: [0, 1, 0], what: 'body' } as any)

const ring: Delivery = (w, me, { radius }, { body, struck, reach }) => {
  const dir = [math.sin(body.yaw), 0, math.cos(body.yaw)]
  const near = asked<(w: W) => { id: number; pos: number[] }[]>(w, 'bodies')(w).filter(b => b.id !== me.id && math.hypot(b.pos[0] - body.pos[0], b.pos[2] - body.pos[2]) <= radius)
  for (const b of near) asked(w, 'strike')(w, w.get(b.id), { ...struck, part: null, point: [...b.pos], dir, what: 'body' })
  reach(near.map(b => b.id))
}
const self: Delivery = (w, me, _numbers, { struck, reach }) => {
  give(w, me, struck)
  reach([me.id])
}
const friend: Delivery = (w, me, { range, cone }, { body, aim, send }) => {
  const to = aim(range)
  if (!to) return
  const from = 'at' in to ? body.pos : to.from, dir = 'at' in to ? to.at.map((v, i) => v - from[i]) : to.dir
  // How many degrees off the aim a point is.
  const off = (at: number[]) => {
    const way = at.map((v, i) => v - from[i])
    return (math.atan2(math.hypot(way[1] * dir[2] - way[2] * dir[1], way[2] * dir[0] - way[0] * dir[2], way[0] * dir[1] - way[1] * dir[0]), way[0] * dir[0] + way[1] * dir[1] + way[2] * dir[2]) * 180) / Math.PI
  }
  const [best] = friendsOf(w, me)
    .filter(f => math.hypot(f.at[0] - body.pos[0], f.at[2] - body.pos[2]) <= range && off(f.at) <= cone)
    .sort((a, b) => off(a.at) - off(b.at))
  if (best) send(best.id)
}

const tables = new WeakMap<object, Record<string, Delivery>>()
function table(w: W): Record<string, Delivery> {
  let t = tables.get(w.world)
  if (!t) tables.set(w.world, (t = Object.assign({ ring, self, friend }, ...modsOf<() => Record<string, Delivery>>(w.world, 'spell3d', 'behaviors').map(b => b()))))
  return t!
}
function deliver(w: W, me: Row, name: string, spell: Spell, cast: Cast) {
  const { key: _key, damage: _damage, story: _story, ...words } = spell
  for (const [word, numbers] of Object.entries(words)) {
    const delivery = table(w)[word]
    if (!delivery) throw new Error(`spell3d has no behavior for the spell ${name}, of the word ${word}: no plugin world.spell3d.mods.behaviors names delivers it`)
    delivery(w, me, numbers, cast)
  }
}

export function spellOf(from: W | Wire, name: string): Spell {
  const world = ('find' in from ? from.world : from.scene.world!) as Record<string, any>
  const spell: Spell | undefined = json(from, world.spell3d.sheet).spells[name]
  if (!spell) throw new Error(`spell3d: there is no spell ${name} in the spell file`)
  return spell
}

const IDLE = { name: null, motion: null, clip: null, t: 0, with: {} }

export function cast(me: Row, w: W, name: string, more: Record<string, unknown> = {}): boolean {
  const spell = spellOf(w, name)
  if (!bodyOf(w, me).press(spell.key)) return false
  const { motion, clip, t } = bodyOf(w, me)
  if (!spell.story.cast[clip]) throw new Error(`spell3d: the spell ${name}'s story does not say when it goes off in ${clip}, which its key ${spell.key} played`)
  me.data.spell = { ...me.data.spell, name, motion, clip, t, with: more, reached: [] }
  return true
}

export function drop(me: Row) {
  me.data.spell = { ...me.data.spell, ...IDLE }
}

// What is on its way to a friend a step nearer, and given to those it has come to. One whose friend has gone is gone too.
function travel(me: Row, w: W, dt: number) {
  const s: Now = me.data.spell
  if (!s.sent.length) return
  const friends = friendsOf(w, me).map(f => f.id)
  const sent = s.sent.filter(e => friends.includes(e.to)).map(e => ({ ...e, left: e.left - dt })), there = sent.filter(e => e.left <= 0)
  me.data.spell = { ...s, sent: sent.filter(e => e.left > 0), reached: [...s.reached, ...there.map(({ n, spell, to }) => ({ n, spell, on: [to] }))] }
  for (const e of there) give(w, w.get(e.to), e.struck)
}

export function run(me: Row, w: W, dt: number) {
  travel(me, w, dt)
  const s: Now = me.data.spell
  if (s.name === null) return
  const body = bodyOf(w, me)
  if (body.motion !== s.motion) return drop(me)
  const name = s.name, clip = s.clip!, spell = spellOf(w, name)
  me.data.spell = { ...s, t: body.t }
  if (body.t < (spell.story.cast[clip].gather.seconds as number)) return
  const n = s.gone + 1, struck: Given = { ...s.with, damage: spell.damage, by: me.id, spell: name }
  me.data.spell = { ...s, ...IDLE, gone: n, last: { name, clip } }
  deliver(w, me, name, spell, {
    body, n, struck,
    aim: range => asked(w, 'aim')(w, me, range),
    reach: on => { me.data.spell = { ...me.data.spell, reached: [...me.data.spell.reached, { n, spell: name, on }] } },
    send: to => { me.data.spell = { ...me.data.spell, sent: [...me.data.spell.sent, { n, spell: name, to, left: spell.story.travel!.seconds, struck }] } },
  })
}
