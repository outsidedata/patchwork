// melee3d: blades held in a body's hands, swung through the world by the clips its body plays, and the
// limbs and blades they meet. Its server half (this file) knows where each blade and each limb stands
// on a step and what a swing passed through; its page half (`melee3d.plugin.ts`) draws them.
//
// melee3d does not know how a body is posed. Each kind of row it knows names the word of the plugin that
// poses it, and that plugin hands melee3d the body's blades, its limbs and its swing through a mod
// (`addons/scenemanager`'s Mods): `<a>.melee3d.ts` beside the plugin `a`, exporting `behaviors()`, `{ <word>:
// Body }`, which the scene names in `world.melee3d.mods.behaviors`. anim delivers `anim`
// (`plugins/anim/anim.melee3d.ts`) and motion3d delivers `motion3d` (`plugins/motion3d/motion3d.melee3d.ts`),
// so a motion3d hero's blade meets an anim fighter's limbs and the other way round, and two motion3d bodies
// meet each other, all by the one sweep below. A kind that names a word nothing delivers throws, naming the
// kind, the word and `world.melee3d.mods.behaviors`.
//
// A Body, the contract a word's owner writes, each handed what it is asked from (`w` on the server, the
// page's `Wire`), the row, and the word's own numbers off the kind's entry:
//   hand(from, me, numbers)           the hand it holds a weapon in, `{ at, way }`: where it is, and the unit way what it
//                                     holds points; null with nothing in it, or lying limp. A body that holds none
//                                     leaves it out.
//   blades(from, me, numbers)         every blade of the body's own (a fist, a shin) now, `{ blade, guard, tip }`, the two ends
//                                     in the world, metres; none for a body lying limp.
//   limbs(from, me, numbers, limbs)   every limb the body still has, `{ limb, a, b, radius }`, posed, in the
//                                     world: `limbs` is `world.melee3d.limbs`, each a capsule between two
//                                     bones of its skeleton; none for a body lying limp, nor a limb the
//                                     row's `off` (dismember3d's) lists.
//   limp(from, me, numbers)           whether the body lies limp, which no swing meets.
//   swinging(from, me, numbers)       the swing the body is in now, or null: `{ swing, open, strike }`, the
//                                     swing's name, whether its blade lands blows on this step (its blow
//                                     is open), and the seconds until its strike (none or less once struck),
//                                     which a body watching it reads as a telegraph.
//
// The fixed numbers of a scene are `world.melee3d`:
//   kinds    `{ <kind>: { <word>: numbers } }`: the kinds of row whose blades and limbs it knows, each by
//            the one word of the plugin that poses it and that word's numbers.
//   limbs    `{ <limb>: { from, to, radius } }`: a body's limbs as a blade meets them, each a capsule
//            of `radius` metres round the line from the bone `from` to the bone `to` of the posed
//            skeleton, named as dismember3d names its segments (`head`, `torso`, `armL`, …).
//   spacing  metres: the most between two points of a blade whose paths a swing follows.
//   edge     m/s: the slowest a point of a blade moves and still lands a blow; slower, a blade
//            resting on a limb or against another blade meets nothing.
//   clash    metres: how near the path of a point of one blade passes another blade to meet it.
//   show     `{ colour, radius, limbs?, struck? }`: the page half draws every blade as a rod of that
//            colour and radius, metres, from its guard to its tip, over everything else; with `limbs`,
//            a colour, every limb's line from bone to bone, and with `struck` too, a limb a swing in
//            play has met (a body's `struck`) in that colour; with no `show`, it draws nothing.
//   sheet    the weapons file's `json` entry in the loader's catalogue, with `preload`, where any row carries `melee`
//   mods     `behaviors`, `[<a>, …]`: the plugins whose words its kinds name; and `bodies`, `(w)` →
//            `{ id, pos }[]`, every body an arcade weapon can reach now (`hitscan3d.melee3d.ts`).
// A scene whose weapons are all arcade gives no `limbs`, `spacing`, `edge` or `clash`: nothing reads them.
//
// The weapons file, `{ weapons: { <name>: weapon } }`. A weapon is exact, its blade followed through every limb it
// passes, unless it gives `arcade`:
//   length            how long it is, metres: a sword, an axe, a club, a straight line from the hand that holds it, the
//                     way it is held
//   strikers          for fists and feet, the limbs that strike, read by the word of the body's kind
//                     (`motion3d.melee3d.ts`)
//   arcade            `{ reach: { <swing>: metres }, part, up }`: nothing is followed. On the step the swing strikes,
//                     every body in front of the swinger and within the swing's `reach`, or `*` for one not given, is
//                     met, on the limb named `part`, `up` metres over its feet, along the way to it.
// A field that is none of these, one that is wrong, or a weapon with none of them, throws, naming the weapon.
//
// A row fights with a weapon of the file while it carries `melee`, `{ name }`. One that carries none is exact, with
// what its kind's own numbers give.
//
// The row of a body that swings carries, written here: `edges`, `{ <blade>: [guard, tip] }`, where
// each blade stood at the end of its last step; `swing`, the name of the swing it is in, or null; and
// `struck`, the `<id>:<part>` of every limb and blade the swing has met. A body's prefab starts them
// `{}`, null and `[]`.
//
// `weaponOf(from, me)` is the row's weapon, or undefined.
// `blades(from, me)`, `limbs(from, me)`, `limp(from, me)` and `swinging(from, me)` are the row's body's,
// by its kind's word. `known(from)` is every row of `kinds`.
// `swing(w, me, dt)`, each step of the body's rule once its body is posed: where each blade stands now
// goes on `edges`. The swing is the body's `swinging`, and lands blows only while it is open: with none
// open, nothing is met and `struck` is emptied; a name other than `swing` starts a new swing, with
// nothing struck yet. In a swing, each blade that stood somewhere at the end of the last step is
// followed from there to where it stands now: points along it, guard to tip, at most `spacing` apart,
// each moving straight from where it was to where it is. A path that passes within a limb's radius of
// its line meets that limb of another known body that is not limp, and one that passes within `clash`
// of another such body's blade meets that blade, each where on its path it comes nearest, `u` of the
// way from the step's start to its end, moving at the point's speed, `|path| / dt`, and only at `edge`
// or faster. Each limb and blade a swing meets is met once: the first path to reach it, the soonest
// point of it. `swing` hands back what it met, soonest first: `{ what, id, part, point, dir, speed, u,
// blade }`, `what` `limb` or `blade`, `part` the limb or the other body's blade, `point` where the path
// came nearest, `dir` the unit way it moved, `blade` the swinging blade's name.
//
// An arcade weapon's `swing` hands back the same, all of it on the one step it strikes, nearest first, `speed` and `u` 0
// and `blade` the weapon's name, and marks `struck` with `landed` (`LANDED`): the swing has met all it will.
//
// `Blow` is the one blow every body's `hit` act is handed for a blade's contact, whichever plugin poses
// the struck body: the limb (`part`), where and which way and how fast the blade met it, the swing's
// `damage` and `knock`, and the striker's id (`by`). What a blow does to a body is its rule's.
//
// melee3d hands npc3d a sword fight through its mod, `melee3d.npc3d.ts`.
import type { Row, W } from '#engine/engine.ts'
import type { Wire } from '#engine/browser.ts'
import { mod, modsOf } from '#addons/scenemanager/scenemanager.addon.ts'
import { json } from '#plugins/loader/loader.sim.ts'
import * as math from '#plugins/math/math.sim.ts'

export type Blade = { blade: string; guard: number[]; tip: number[] }
export type Limb = { limb: string; a: number[]; b: number[]; radius: number }
export type Limbs = Record<string, { from: string; to: string; radius: number }>
export type Swinging = { swing: string; open: boolean; strike: number }
export type Contact = { what: 'limb' | 'blade'; id: number; part: string; point: number[]; dir: number[]; speed: number; u: number; blade: string }
export type Blow = { what: 'blade'; part: string; point: number[]; dir: number[]; speed: number; damage: number; knock: number; by: number }
// The hand a body holds a weapon in: where it is, and the unit way what it holds points.
export type Hand = { at: number[]; way: number[] }
export type Body = {
  hand?(from: W | Wire, me: Row, numbers: any): Hand | null
  blades(from: W | Wire, me: Row, numbers: any): Blade[]
  limbs(from: W | Wire, me: Row, numbers: any, limbs: Limbs): Limb[]
  limp(from: W | Wire, me: Row, numbers: any): boolean
  swinging(from: W | Wire, me: Row, numbers: any): Swinging | null
}
export type Weapon = {
  length?: number
  strikers?: Record<string, unknown>
  arcade?: { reach: Record<string, number>; part: string; up: number }
}
type Numbers = {
  sheet?: string
  kinds: Record<string, Record<string, unknown>>
  limbs: Limbs
  spacing: number
  edge: number
  clash: number
}

const worldOf = (from: W | Wire): Record<string, any> => ('find' in from ? from.world : from.scene.world!)
const numbers = (from: W | Wire): Numbers => worldOf(from).melee3d

// Every weapon of the weapons file, checked once.
const checked = new WeakSet<object>()
function weaponsOf(from: W | Wire): Record<string, Weapon> {
  const { sheet } = numbers(from)
  if (!sheet) throw new Error('melee3d: a row carries melee { name }, and world.melee3d names no sheet of weapons')
  const file: { weapons: Record<string, Weapon> } = json(from, sheet)
  if (checked.has(file)) return file.weapons
  if (typeof file?.weapons !== 'object' || file.weapons === null) throw new Error(`melee3d: the weapons file ${sheet} is not { weapons }`)
  for (const [name, weapon] of Object.entries(file.weapons)) {
    for (const k of Object.keys(weapon)) if (!['length', 'strikers', 'arcade'].includes(k)) throw new Error(`melee3d: the weapon ${name} has ${k}, which is none of length, strikers, arcade`)
    const metres = (v: unknown) => typeof v === 'number' && v > 0
    const a = weapon.arcade
    if (weapon.length === undefined ? !weapon.strikers && !a : !metres(weapon.length)) throw new Error(`melee3d: the weapon ${name}'s length is ${JSON.stringify(weapon.length)}, and it is how long it is, in metres`)
    if (!a) continue
    if (Object.keys(a).length !== 3 || typeof a.reach !== 'object' || a.reach === null || !Object.values(a.reach).length || !Object.values(a.reach).every(metres) || typeof a.part !== 'string' || !metres(a.up)) {
      throw new Error(`melee3d: the weapon ${name}'s arcade is ${JSON.stringify(a)}, and it is { reach: { <swing, or *>: metres }, part, up }`)
    }
  }
  checked.add(file)
  return file.weapons
}

// The weapon a row fights with, or undefined for one that carries no `melee`.
export function weaponOf(from: W | Wire, me: Row): Weapon | undefined {
  const name = me.data.melee?.name
  if (name === undefined) return undefined
  const weapons = weaponsOf(from)
  if (!weapons[name]) throw new Error(`melee3d: the ${me.kind} ${me.id} fights with ${name}, which the weapons file has not: it has ${Object.keys(weapons).join(', ')}`)
  return weapons[name]
}

// The table of words, every plugin `mods.behaviors` names laid over the last, made once per world.
const tables = new WeakMap<object, Record<string, Body>>()
function table(from: W | Wire): Record<string, Body> {
  const world = worldOf(from)
  let t = tables.get(world)
  if (!t) {
    t = Object.assign({}, ...modsOf<() => Record<string, Body>>(world, 'melee3d', 'behaviors').map(b => b())) as Record<string, Body>
    tables.set(world, t)
  }
  return t
}

// A row's body by its kind's one word, and that word's numbers.
function bodyOf(from: W | Wire, me: Row): { body: Body; word: string; numbers: unknown } {
  const entry = numbers(from).kinds[me.kind]
  if (!entry) throw new Error(`melee3d knows no kind ${me.kind}: world.melee3d.kinds names none`)
  const words = Object.keys(entry)
  if (words.length !== 1) throw new Error(`melee3d kinds.${me.kind} names ${words.length ? words.join(', ') : 'no word'}: a kind names the one word of the plugin that poses it`)
  const body = table(from)[words[0]]
  if (!body) throw new Error(`melee3d has no behavior for ${me.kind}, of the word ${words[0]}: no plugin world.melee3d.mods.behaviors names delivers it`)
  const weapon = weaponOf(from, me)
  return { body, word: words[0], numbers: weapon ? { ...(entry[words[0]] as object), strikers: weapon.strikers } : entry[words[0]] }
}

export function blades(from: W | Wire, me: Row): Blade[] {
  const { body, word, numbers: n } = bodyOf(from, me)
  const length = weaponOf(from, me)?.length
  if (length === undefined) return body.blades(from, me, n)
  // A sword: a straight line from the hand, as long as it is.
  if (!body.hand) throw new Error(`melee3d: the ${me.kind} ${me.id} holds ${me.data.melee.name}, and its body, of the word ${word}, has no hand to hold it`)
  const hand = body.hand(from, me, n)
  if (!hand) return []
  return [{ blade: me.data.melee.name, guard: hand.at, tip: hand.at.map((v, i) => v + hand.way[i] * length) }]
}

export function limbs(from: W | Wire, me: Row): Limb[] {
  const { body, numbers: n } = bodyOf(from, me)
  return body.limbs(from, me, n, numbers(from).limbs)
}

export function limp(from: W | Wire, me: Row): boolean {
  const { body, numbers: n } = bodyOf(from, me)
  return body.limp(from, me, n)
}

export function swinging(from: W | Wire, me: Row): Swinging | null {
  const { body, numbers: n } = bodyOf(from, me)
  return body.swinging(from, me, n)
}

// Every row of the kinds melee3d knows.
export function known(from: W | Wire): Row[] {
  const kinds = Object.keys(numbers(from).kinds)
  return 'find' in from ? kinds.flatMap(k => from.all(k)) : from.rows.filter(r => kinds.includes(r.kind))
}

// The nearest points of the segments p0–p1 and q0–q1: `s` along the first and `t` along the second,
// each 0 to 1, and the distance between them (Ericson, Real-Time Collision Detection, 5.1.9).
function nearest(p0: number[], p1: number[], q0: number[], q1: number[]) {
  const d1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]
  const d2 = [q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]]
  const r = [p0[0] - q0[0], p0[1] - q0[1], p0[2] - q0[2]]
  const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r)
  const clamp = (v: number) => Math.min(1, Math.max(0, v))
  let s: number, t: number
  if (a <= 1e-12 && e <= 1e-12) s = t = 0
  else if (a <= 1e-12) { s = 0; t = clamp(f / e) }
  else {
    const c = dot(d1, r)
    if (e <= 1e-12) { t = 0; s = clamp(-c / a) }
    else {
      const b = dot(d1, d2), den = a * e - b * b
      s = den > 1e-12 ? clamp((b * f - c * e) / den) : 0
      t = (b * s + f) / e
      if (t < 0) { t = 0; s = clamp(-c / a) }
      else if (t > 1) { t = 1; s = clamp((b - c) / a) }
    }
  }
  const p = [p0[0] + d1[0] * s, p0[1] + d1[1] * s, p0[2] + d1[2] * s]
  const q = [q0[0] + d2[0] * t, q0[1] + d2[1] * t, q0[2] + d2[2] * t]
  return { s, t, p, distance: math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) }
}

const lerp = (a: number[], b: number[], s: number) => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s]

// The mark on a row's `struck` that an arcade swing has landed, all of it at once.
export const LANDED = 'landed'

// An arcade weapon's swing: on the step it strikes, every body in front and within its reach is met.
function reached(w: W, me: Row, { reach, part, up }: NonNullable<Weapon['arcade']>): Contact[] {
  const d = me.data
  const playing = swinging(w, me)
  const live = playing && playing.open ? playing.swing : null
  if (live === null || d.swing !== live) {
    d.swing = live
    d.struck = []
  }
  if (live === null || playing!.strike > 0 || d.struck.length) return []
  const far = reach[live] ?? reach['*']
  if (far === undefined) throw new Error(`melee3d: ${me.kind}'s swing ${live} is arcade, and its weapon ${d.melee.name}'s reach gives neither ${live} nor *`)
  const bodies = mod<(w: W) => { id: number; pos: number[] }[]>(w.world, 'melee3d', 'bodies')
  if (!bodies) throw new Error('melee3d: an arcade weapon is swung, and the scene names no world.melee3d.mods.bodies')
  const ahead = [math.sin(d.yaw), math.cos(d.yaw)]
  const met = bodies(w).flatMap(b => {
    const x = b.pos[0] - d.pos[0], z = b.pos[2] - d.pos[2], gap = math.hypot(x, z)
    if (b.id === me.id || gap > far || x * ahead[0] + z * ahead[1] <= 0) return []
    return [{ gap, met: { what: 'limb', id: b.id, part, point: [b.pos[0], b.pos[1] + up, b.pos[2]], dir: [x / gap, 0, z / gap], speed: 0, u: 0, blade: d.melee.name } as Contact }]
  }).sort((a, b) => a.gap - b.gap).map(m => m.met)
  d.struck = [LANDED, ...met.map(c => `${c.id}:${c.part}`)]
  return met
}

export function swing(w: W, me: Row, dt: number): Contact[] {
  const d = me.data
  const arcade = weaponOf(w, me)?.arcade
  if (arcade) return reached(w, me, arcade)
  const n = numbers(w)
  const now = blades(w, me)
  const before: Record<string, number[][]> = d.edges ?? {}
  d.edges = Object.fromEntries(now.map(b => [b.blade, [b.guard, b.tip]]))
  const playing = swinging(w, me)
  const live = playing && playing.open ? playing.swing : null
  if (live === null) {
    d.swing = null
    d.struck = []
    return []
  }
  if (d.swing !== live) {
    d.swing = live
    d.struck = []
  }
  const struck = new Set<string>(d.struck)
  const others = known(w).filter(r => r.id !== me.id && !limp(w, r))
  const found = new Map<string, Contact>()
  for (const b of now) {
    const was = before[b.blade]
    if (!was) continue
    const [g0, t0] = was
    const length = math.hypot(b.tip[0] - b.guard[0], b.tip[1] - b.guard[1], b.tip[2] - b.guard[2])
    const count = Math.max(1, Math.ceil(length / n.spacing))
    const paths = Array.from({ length: count + 1 }, (_, i) => [lerp(g0, t0, i / count), lerp(b.guard, b.tip, i / count)])
    const reach = length + math.hypot(b.guard[0] - g0[0], b.guard[1] - g0[1], b.guard[2] - g0[2]) + 2.5
    for (const r of others) {
      if (math.hypot(r.data.pos[0] - b.guard[0], r.data.pos[2] - b.guard[2]) > reach) continue
      const meet = (key: string, what: 'limb' | 'blade', part: string, a: number[], c: number[], within: number) => {
        if (struck.has(key)) return
        for (const [p0, p1] of paths) {
          const near = nearest(p0, p1, a, c)
          if (near.distance > within) continue
          const move = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]
          const l = math.hypot(move[0], move[1], move[2])
          const speed = l / dt
          if (speed < n.edge) continue
          const had = found.get(key)
          if (had && had.u <= near.s) continue
          found.set(key, { what, id: r.id, part, point: near.p, dir: move.map(v => v / l), speed, u: near.s, blade: b.blade })
        }
      }
      for (const l of limbs(w, r)) meet(`${r.id}:${l.limb}`, 'limb', l.limb, l.a, l.b, l.radius)
      for (const o of blades(w, r)) meet(`${r.id}:${o.blade}`, 'blade', o.blade, o.guard, o.tip, n.clash)
    }
  }
  const met = [...found.values()].sort((a, b) => a.u - b.u)
  d.struck = [...struck, ...met.map(c => `${c.id}:${c.part}`)]
  return met
}
