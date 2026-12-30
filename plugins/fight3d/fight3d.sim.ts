// fight3d: a fight between bodies. A body that strikes lands blows with what its swing sweeps, and is frozen for the
// strike's hitstop; a body struck is frozen, shoved the way the strike went, bleeds where it was met, is jolted (the
// joints about where it was met turned at once by the blow, each springing back onto whatever its clips pose) or plays
// a reaction by where and how hard it was hit, and walks back to where it stands once it has recovered. fight3d has no row and
// draws nothing: its server half (this file) is called by each fighting kind's rule, and every field it keeps is on
// that kind's own row.
//
// fight3d does not know how a body is posed, moved or swept. The sweep is a mod, `swing` (melee3d's,
// `plugins/melee3d/melee3d.fight3d.ts`), the blood a mod, `blood` (particle3d's,
// `plugins/particle3d/particle3d.fight3d.ts`), and the rest is the body's: each kind of `world.fight3d.kinds` names the
// words of the plugins that pose and move it, and each word's owner hands fight3d what it does for that body through
// `<a>.fight3d.ts`, exporting `behaviors()`, `{ <word>: Body }`, which the scene names in
// `world.fight3d.mods.behaviors`. anim delivers `anim` (`plugins/anim/anim.fight3d.ts`: where its joints stand, and a
// reaction clip) and walker delivers `walker` (`plugins/walker/walker.fight3d.ts`: the shove and the walk home). A
// kind that names a word nothing delivers throws, naming the kind, the word and `world.fight3d.mods.behaviors`. The
// jolt is drawn by the plugin that poses the body: fight3d hands anim its `bends` (`fight3d.anim.ts`, named in
// `world.anim.mods.bends`).
//
// A Body, the contract a word's owner writes, each part optional, each handed `w`, the row, and the word's own
// numbers off the kind's entry:
//   react(w, me, numbers, hurt)        plays the body's reaction to a blow: `hurt` is `{ blow, side, weight, low }`,
//                                      melee3d's `Blow`, the side of the body it came from (`front`, `back`,
//                                      `left` or `right`), `small` or `large`, and whether it landed on a limb of
//                                      the kind's `low`.
//   reacting(w, me, numbers)           whether a reaction plays now, so the body is not walked home through it.
//   fall(w, me, numbers, hurt)         lays the body down for a knockdown, held where the clip ends; `hurt` as in `react`.
//   rise(w, me, numbers, side)         gets the body up again, `side` the side the blow that felled it came from.
//   joint(w, me, numbers, suffix)      where the joint whose name ends with `suffix` stands in the world this step,
//                                      metres: what a jolt turns each joint about.
//   carry(w, me, numbers, move)        the body moved [x, z] metres across the ground, stopped where it is stopped.
//   seek(w, me, numbers, at, within)   the body walked toward `at` [x, z] this step; true once it stands within
//                                      `within` metres of it.
// fight3d asks each part of the one word of the kind that gives it; a part two words give throws, and a part it
// needs that no word gives throws, naming the kind and the part.
//
// The fixed numbers of a scene are `world.fight3d`:
//   kinds  `{ <kind>: entry }`: the kinds of row that fight. An entry's own fields are fight3d's; every other field
//          is a word, its value that word's numbers.
//     strikes  `{ <swing>: { damage?, knock, stop? } }`, by the name of the swing melee3d's `swing` reports (the clip
//              it strikes with): its damage, the knock its blow pushes with (m/s), and the striker's hitstop when
//              it lands (s); a striker kind gives it. One with no `damage` hands a blow of 0, for a struck body that
//              works out what it takes itself (rpg3d's) and hands `wound` the blow with it.
//     stop     s: the striker's hitstop for a strike that gives none, and a struck body's freeze.
//     pace     0 to 1: the share of a step a struck body's clips run while its freeze lasts (a body motion3d plays
//              is frozen by motion3d's own `pace`, which honours the row's `stop`).
//     drag     1/s: how fast a struck body's shove runs out; a shove of `knock` m/s carries it `knock / drag` metres.
//     large    damage: a blow of this or more is `large`, less is `small`.
//     low      the limbs of melee3d's `limbs` a blow on which is `low`.
//     blood    the particle3d effect thrown where a blow meets the body, along the way the strike moved, falling
//              to the ground under it; none, no blood.
//     home     metres: how far from its `at` a struck body may stand before it walks back.
//     recover  s, which a kind may leave out (0): how long after a blow a struck body stands before it walks back.
//     jolt     `{ stiffness, damping, gain, most, limbs, body? }`, which a kind may leave out: a blow turns the joints
//              about where it met the body at once, and each springs back. `limbs` is `{ <limb>: { <joint suffix>:
//              give } }`, the joints a blow on each of melee3d's limbs turns, each by `gain` (radians per m·m/s) × its
//              give × the blow's torque about it (where it met the body less where the joint stands, crossed with
//              its way × its knock); and `body`, `{ <joint suffix>: give }`, the joints a blow on any limb turns
//              that the limb's entry does not name, by the same torque about the body's feet instead: the lean of the
//              whole body, the hips and spine thrown back, the knees buckling, the arms flung (a negative give turns
//              a joint the other way). Each turn is held within `most` radians; each joint's
//              turn then springs back at `stiffness` (1/s²), slowed by `damping` (1/s), at the share of the step its
//              clips run. A kind with no
//              `jolt` takes a reaction from a word's `react`, and one with neither throws on its first blow.
//     knockdown `{ from, knock, drag, lie, stop?, blood? }`, which a kind may leave out: a blow of `from` damage or more
//              puts the body on the ground instead of jolting or reacting to it. It is thrown the way the blade went at
//              `knock` m/s (in place of the blow's), the shove running out at `drag` 1/s (a slide of `knock / drag`
//              metres), frozen for `stop` (else the kind's), the blood `blood` (else the kind's) thrown; a word's `fall`
//              lays it down, and after `lie` seconds of play on the ground a word's `rise` gets it up, and only then
//              does it walk home. A blow on a body that lies is taken (frozen, shoved, blood, counted) and does nothing
//              else. A kind that gives it names a word that gives `fall` and `rise`, or throws on the first knockdown.
//   mods   `{ swing, blood?, behaviors }`: `swing`, the plugin that sweeps a striker's swing (melee3d), which
//          `strike` throws without; `blood`, the plugin that throws an effect (particle3d), with none no blood is
//          thrown; `behaviors`, the plugins whose words the kinds name.
//
// The row of a fighting kind carries, written here: `stop`, seconds left of the freeze a blow put it in; and a
// struck body's `shove`, [x, z] m/s, `hits`, the blows it has taken, `since`, seconds of play since the last, and
// `jolt`, `{ <joint suffix>: [turn x, y, z, turning x, y, z] }`, each jolted joint's turn in the body's frame
// (radians) and how fast it turns (radians a second), a joint dropped once both are under a ten-thousandth, `down`,
// seconds of play left lying (0 not lying) and `fell`, the side the blow that felled it came from until the clip that
// gets it up has played, '' once it stands; and
// reads `at` [x, z], where it stands, and its `pos` and `yaw`. A struck body's prefab starts them 0, [0, 0], 0, 0,
// 0, '' and {}, and its `actors` entry places it.
//
// `strike(w, me, dt)`, each step of a striker's rule once its body is posed: the `swing` mod's sweep, and the soonest
// limb of each body it meets that this swing has not landed on is that body's `hit` act (no seat may send it),
// handed melee3d's `Blow` with the striker's `strikes` for the swing (a swing it gives none for throws, naming it),
// and the striker frozen for the strike's `stop`, else the kind's. Every other limb of a body the swing has landed
// on is passed through.
// `wound(w, me, blow)`, a struck body's `hit`: it is frozen for the kind's `stop`, shoved the way the blade went
// across the ground at the blow's `knock`, its `blood` thrown, its `hits` counted and `since` begun again, jolted
// by its kind's `jolt`, and its reaction played where a word gives `react`: the side is the way the blade came from
// (back along the way it moved, across the ground) about the way the body faces, `front` within 45°, `back` beyond
// 135°, `left` or `right` between. A blow of the kind's `knockdown` `from` damage lays it down instead (`fall`,
// thrown at the knockdown's `knock`), for its `lie`.
// `freeze(w, me, dt)`, before a struck body's clips are stepped: the share of the step they run, the kind's `pace`
// while `stop` lasts and 1 after, `stop` counted down.
// `settle(w, me, dt)`, with the step's time of play: `since` counted on, the time lying counted down and the body
// got up (`rise`) when it is out, `fell` put back to '' once it is up, and each jolted joint's spring stepped.
// `shoved(w, me, dt)`, after: the body carried by its shove over `dt` seconds of play (`carry`), the shove eased
// toward nothing at `drag` (the knockdown's while it lies).
// `home(w, me)`: while no reaction plays, `recover` seconds have passed since the last blow and the body stands
// further than `home` from `at`, it is walked back (`seek`); true once it stands at home and may, when its rule
// turns it to its facing.
// `bends(me)`: each jolted joint's turn, by its suffix, which `fight3d.anim.ts` hands anim.
import type { Arg, Row, W } from '#engine/engine.ts'
import { mod, modsOf } from '#addons/scenemanager/scenemanager.addon.ts'
import type { Blow, Contact } from '#plugins/melee3d/melee3d.sim.ts'
import * as math from '#plugins/math/math.sim.ts'

export type Side = 'front' | 'back' | 'left' | 'right'
export type Hurt = { blow: Blow; side: Side; weight: 'small' | 'large'; low: boolean }
export type Body = {
  react?(w: W, me: Row, numbers: any, hurt: Hurt): void
  fall?(w: W, me: Row, numbers: any, hurt: Hurt): void
  rise?(w: W, me: Row, numbers: any, side: Side): void
  reacting?(w: W, me: Row, numbers: any): boolean
  joint?(w: W, me: Row, numbers: any, suffix: string): number[]
  carry?(w: W, me: Row, numbers: any, move: number[]): void
  seek?(w: W, me: Row, numbers: any, at: number[], within: number): boolean
}
type Jolt = { stiffness: number; damping: number; gain: number; most: number; limbs: Record<string, Record<string, number>>; body?: Record<string, number> }
export type Swing = (w: W, me: Row, dt: number) => Contact[]
export type Blood = (w: W, effect: string, at: number[], spawn: { dir: number[]; floor: number }) => void
type Strike = { damage?: number; knock: number; stop?: number }
type Knockdown = { from: number; knock: number; drag: number; lie: number; stop?: number; blood?: string }
type Entry = {
  strikes?: Record<string, Strike>
  stop: number
  pace?: number
  drag?: number
  large?: number
  low?: string[]
  blood?: string
  home?: number
  recover?: number
  jolt?: Jolt
  knockdown?: Knockdown
  [word: string]: unknown
}

const OWN = new Set(['strikes', 'stop', 'pace', 'drag', 'large', 'low', 'blood', 'home', 'recover', 'jolt', 'knockdown'])
// A joint's spring settled: its turn and its turning both under this (radians, radians a second), and dropped.
const SETTLED = 1e-4
const DEG = Math.PI / 180
const wrap = (a: number) => a - 2 * Math.PI * Math.ceil((a - Math.PI) / (2 * Math.PI))

// A kind's entry, or a throw naming it.
function entryOf(w: W, me: Row): Entry {
  const e = w.world.fight3d?.kinds?.[me.kind]
  if (!e) throw new Error(`fight3d knows no kind ${me.kind}: world.fight3d.kinds names none`)
  return e
}

// The kind's entry's number `key`, or a throw naming it.
function need<K extends keyof Entry>(me: Row, e: Entry, key: K): NonNullable<Entry[K]> {
  const v = e[key]
  if (v === undefined) throw new Error(`fight3d kinds.${me.kind} gives no ${String(key)}`)
  return v as NonNullable<Entry[K]>
}

// The table of words, every plugin `mods.behaviors` names laid over the last, made once per world.
const tables = new WeakMap<object, Record<string, Body>>()
function table(w: W): Record<string, Body> {
  let t = tables.get(w.world)
  if (!t) {
    t = Object.assign({}, ...modsOf<() => Record<string, Body>>(w.world, 'fight3d', 'behaviors').map(b => b())) as Record<string, Body>
    tables.set(w.world, t)
  }
  return t
}

// The one word of the kind whose body gives `part`, with that word's numbers; undefined when none gives it.
function partOf<P extends keyof Body>(w: W, me: Row, part: P): { fn: NonNullable<Body[P]>; numbers: unknown } | undefined {
  const e = entryOf(w, me)
  const t = table(w)
  let got: { fn: NonNullable<Body[P]>; numbers: unknown; word: string } | undefined
  for (const word of Object.keys(e).filter(k => !OWN.has(k))) {
    const body = t[word]
    if (!body) throw new Error(`fight3d has no behavior for ${me.kind}, of the word ${word}: no plugin world.fight3d.mods.behaviors names delivers it`)
    const fn = body[part]
    if (!fn) continue
    if (got) throw new Error(`fight3d kinds.${me.kind}: ${got.word} and ${word} both give ${part}; a part is one word's`)
    got = { fn: fn as NonNullable<Body[P]>, numbers: e[word], word }
  }
  return got
}

function partNeeded<P extends keyof Body>(w: W, me: Row, part: P) {
  const got = partOf(w, me, part)
  if (!got) throw new Error(`fight3d kinds.${me.kind} names no word that gives ${part}`)
  return got
}

export function strike(w: W, me: Row, dt: number) {
  const swing = mod<Swing>(w.world, 'fight3d', 'swing')
  if (!swing) throw new Error('fight3d strikes with world.fight3d.mods.swing, and the scene names none')
  const met = swing(w, me, dt)
  if (!met.length) return
  const e = entryOf(w, me)
  const live: string = me.data.swing
  // The bodies this swing landed on before this step: the struck it held before what it met now.
  const struck: string[] = me.data.struck
  const landed = new Set(struck.slice(0, struck.length - met.length).map(key => Number(key.split(':')[0])))
  for (const c of met) {
    if (c.what !== 'limb' || landed.has(c.id)) continue
    const s = e.strikes?.[live]
    if (!s) throw new Error(`fight3d: ${me.kind}'s swing ${live} met ${w.get(c.id).kind}'s ${c.part}, and world.fight3d.kinds.${me.kind}.strikes gives no ${live}`)
    const blow: Blow = { what: 'blade', part: c.part, point: c.point, dir: c.dir, speed: c.speed, damage: s.damage ?? 0, knock: s.knock, by: me.id }
    w.call(w.get(c.id), 'hit', -1, blow as unknown as Arg)
    me.data.stop = s.stop ?? e.stop
    landed.add(c.id)
  }
}

export function wound(w: W, me: Row, blow: Blow) {
  const e = entryOf(w, me)
  const d = me.data
  // A body already down lies where it is: it takes the blow (frozen, shoved, bleeding, counted) and nothing more.
  const lying: boolean = d.down > 0
  const k = e.knockdown
  const floors = !lying && k !== undefined && blow.damage >= k.from
  d.stop = floors ? k.stop ?? e.stop : e.stop
  d.hits += 1
  d.since = 0
  // Shoved the way the blade went, across the ground, at the blow's `knock` metres a second, or a knockdown's.
  const across = math.hypot(blow.dir[0], blow.dir[2])
  const knock = floors ? k.knock : blow.knock
  d.shove = across > 0 ? [(blow.dir[0] / across) * knock, (blow.dir[2] / across) * knock] : [0, 0]
  // Blood where the blade met the body, thrown on the way the blade went, falling to the ground under the body.
  const blood = mod<Blood>(w.world, 'fight3d', 'blood')
  const spill = floors ? k.blood ?? e.blood : e.blood
  if (blood && spill) blood(w, spill, blow.point, { dir: blow.dir, floor: d.pos[1] })
  if (lying) return
  // The way the blade came from: back along the way it moved, across the ground, about the way the body faces.
  const off = wrap(math.atan2(-blow.dir[0], -blow.dir[2]) - d.yaw) / DEG
  const side: Side = Math.abs(off) <= 45 ? 'front' : Math.abs(off) > 135 ? 'back' : off > 0 ? 'left' : 'right'
  const hurt: Hurt = { blow, side, weight: blow.damage >= need(me, e, 'large') ? 'large' : 'small', low: need(me, e, 'low').includes(blow.part) }
  if (floors) {
    const fall = partNeeded(w, me, 'fall')
    fall.fn(w, me, fall.numbers, hurt)
    d.down = k.lie
    d.fell = side
    return
  }
  if (e.jolt) jolt(w, me, e.jolt, blow)
  const react = partOf(w, me, 'react')
  if (react) react.fn(w, me, react.numbers, hurt)
  else if (!e.jolt) throw new Error(`fight3d kinds.${me.kind} gives no jolt and names no word that gives react: a blow would do nothing to it`)
}

// The jolt (the header's Jolt): each joint the struck limb's entry names turned at once by the blow's torque about
// it, and each joint the kind's `body` names (that the limb's entry does not) turned by the blow's torque about the
// body's feet, the lean of the whole body. The torque is `gain` × the give × (where the blow met − the joint, or the
// feet) × (its way × its knock), taken into the body's frame (x its left, y up, z ahead) and laid on the turn the
// joint has, held within `most`; its turning left as it was.
function jolt(w: W, me: Row, j: Jolt, blow: Blow) {
  const own = j.limbs[blow.part] ?? {}
  const lean = Object.entries(j.body ?? {}).filter(([bone]) => !(bone in own))
  if (!Object.keys(own).length && !lean.length) return
  const d = me.data
  const c = math.cos(d.yaw), s = math.sin(d.yaw)
  const push = [blow.dir[0] * blow.knock, blow.dir[1] * blow.knock, blow.dir[2] * blow.knock]
  const out: Record<string, number[]> = { ...d.jolt }
  const turn = (bone: string, at: number[], give: number) => {
    const r = [blow.point[0] - at[0], blow.point[1] - at[1], blow.point[2] - at[2]]
    const tw = [r[1] * push[2] - r[2] * push[1], r[2] * push[0] - r[0] * push[2], r[0] * push[1] - r[1] * push[0]]
    // The world's turn taken into the body's frame: the yaw taken off about y.
    const k = j.gain * give
    const tb = [(tw[0] * c - tw[2] * s) * k, tw[1] * k, (tw[0] * s + tw[2] * c) * k]
    const had = out[bone] ?? [0, 0, 0, 0, 0, 0]
    let th = [had[0] + tb[0], had[1] + tb[1], had[2] + tb[2]]
    const angle = math.hypot(th[0], th[1], th[2])
    if (angle > j.most) th = th.map(v => (v * j.most) / angle)
    out[bone] = [th[0], th[1], th[2], had[3], had[4], had[5]]
  }
  if (Object.keys(own).length) {
    const joint = partNeeded(w, me, 'joint')
    for (const [bone, give] of Object.entries(own)) turn(bone, joint.fn(w, me, joint.numbers, bone), give)
  }
  for (const [bone, give] of lean) turn(bone, d.pos, give)
  d.jolt = out
}

export function settle(w: W, me: Row, dt: number) {
  const e = entryOf(w, me)
  const d = me.data
  d.since += dt
  // A body that lies down is on the ground for the knockdown's `lie` seconds of play, then gets up.
  if (d.down > 0) {
    d.down = Math.max(0, d.down - dt)
    if (d.down === 0) {
      const rise = partNeeded(w, me, 'rise')
      rise.fn(w, me, rise.numbers, d.fell)
    }
  } else if (d.fell !== '') {
    // Getting up: once the clip that gets it up has played, it stands.
    const reacting = partOf(w, me, 'reacting')
    if (!reacting || !reacting.fn(w, me, reacting.numbers)) d.fell = ''
  }
  const j = e.jolt
  if (!j) return
  const out: Record<string, number[]> = {}
  for (const [bone, v] of Object.entries(d.jolt as Record<string, number[]>)) {
    // Semi-implicit Euler: the turning eased by the spring and the damping, then the turn moved on by it.
    const om = [0, 1, 2].map(i => v[3 + i] + (-j.stiffness * v[i] - j.damping * v[3 + i]) * dt)
    const th = [0, 1, 2].map(i => v[i] + om[i] * dt)
    if (math.hypot(th[0], th[1], th[2]) < SETTLED && math.hypot(om[0], om[1], om[2]) < SETTLED) continue
    out[bone] = [...th, ...om]
  }
  d.jolt = out
}

// The turn each jolted joint stands at, by its suffix: what fight3d's `bends` mod hands anim.
export function bends(me: Row): Record<string, number[]> {
  const out: Record<string, number[]> = {}
  for (const [bone, v] of Object.entries((me.data.jolt ?? {}) as Record<string, number[]>)) out[bone] = [v[0], v[1], v[2]]
  return out
}

export function freeze(w: W, me: Row, dt: number): number {
  const e = entryOf(w, me)
  const d = me.data
  const pace = d.stop > 0 ? need(me, e, 'pace') : 1
  d.stop = Math.max(0, d.stop - dt)
  return pace
}

export function shoved(w: W, me: Row, dt: number) {
  const e = entryOf(w, me)
  const d = me.data
  const by = [d.shove[0] * dt, d.shove[1] * dt]
  const kept = math.exp(-(d.down > 0 && e.knockdown ? e.knockdown.drag : need(me, e, 'drag')) * dt)
  d.shove = [d.shove[0] * kept, d.shove[1] * kept]
  if (!by[0] && !by[1]) return
  const carry = partNeeded(w, me, 'carry')
  carry.fn(w, me, carry.numbers, by)
}

export function home(w: W, me: Row): boolean {
  const e = entryOf(w, me)
  const reacting = partOf(w, me, 'reacting')
  if (reacting && reacting.fn(w, me, reacting.numbers)) return false
  if (me.data.since < (e.recover ?? 0)) return false
  const seek = partNeeded(w, me, 'seek')
  return seek.fn(w, me, seek.numbers, me.data.at, need(me, e, 'home'))
}
