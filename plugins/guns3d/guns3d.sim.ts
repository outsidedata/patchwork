// guns3d: a person holding a gun, firing it, reloading it and handling it, out of the box. Every gun is one machine,
// run each step on the row that holds it:
//
//   aim → target → sights → trigger → charge → action → feed → spread → flight → after
//   page: the gun drawn in the holder's hands, its moves played, its look (`guns3d.plugin.ts`)
//
// Everything a game says about its guns is one sheet (`guns3d.sheet.ts`): each gun's item, damage, words, look,
// points and moves, each holder's fit, and the shapes hands make. What a person does with the gun (carry it, aim it,
// fire it, reload it, inspect it) is a move (`guns3d.moves.ts`), a file of cues on a timeline, which the sheet's gun
// names by role. guns3d runs the stages, keeps the pause carried from round to round, rolls every die, plays each
// move's clock, writes the gun's state and its shots on the holder's row, and throws naming a word nothing delivered.
// Each stage is a table from a word to a behavior, every word delivered by the plugin that knows it, through the mods
// `world.guns3d.mods.behaviors` names, each `<a>.guns3d.ts` exporting `behaviors()`, `{ <word>: Behavior }`, laid over
// the last in the list's order.
//
// The numbers. `world.guns3d`:
//   sheet  the sheet's `json` entry in the loader's catalogue, with `preload`
//   hold   seconds a shot stays on the holder's `fired` ledger: longer than a frame, so a page that takes two steps'
//          packets in one frame still draws it once, and no shorter than the longest shot move of any gun, so the
//          page plays each round's move through
//   mods   `holder`: the plugin that draws the holder's body (`guns3d.plugin.ts`); `body`: the plugin that hands the
//          rule the holder's body, `body(w, row)` → `{ kind, pos, yaw }`, its kind in the sheet's `holders`, where it
//          stands and the way it faces, as the `holder` plugin draws it (a gun with a `sights` word needs it);
//          `mount`: the plugin that draws the mounts of the second path's guns (`guns3d.plugin.ts`);
//          `behaviors`: the plugins that deliver words.
// A field of `world.guns3d` that is none of these throws, naming it. Every move a gun names is a `json` entry with
// `preload`.
//
// The holder. A row is a holder while it carries `gun`, its starting value in its kind's prefab: `{ name }`, the gun
// it holds; every other field of it is guns3d's, written by `arm` the first step it runs:
//   carry, carried, carryT   the carry move the gun is held in (a role of the gun's moves), the one before it, and
//                the seconds since it changed, which the page fades the one into the other over
//   held, was    the trigger now and last step
//   pressed      the rounds this press of the trigger has let go
//   mode         the trigger's mode, a name of the trigger word's (`semi`, `auto`)
//   pause        seconds until a round may go: each step takes off its seconds, and each round adds the action's
//                interval, so a held trigger fires at the action's rate whatever the step; it never goes below 0
//                while nothing wants a round, so no round is banked
//   move, moveT  the act playing (a role of the gun's moves, '' for none) and the seconds since it began
//   act          true while the act plays: no round goes and no other act begins
//   done         true once the act's `done` moment has passed and the feed has been told (`loaded`)
//   shown        the clips of the gun's own the trigger and the feed say show its state (its selector's mode, its
//                rounds), which the page poses the gun in under the moves playing, written by `run` as they change
//   shots        how many rounds it has fired, the id of the last
//   fired        the ledger, `[{ id, age, move, from, dir, to, normal, what, hit? }]`: each round of the last `hold`
//                seconds, the move it fired with (the feed's, a shot), its line and what it met (`to` its end, `what`
//                hitscan3d's, null for nothing, `hit` the id of the body met), `age` the seconds since it went
//   and what the words keep on it: the feed's rounds, the spread's bloom, the sights' `sighted`, the after's kick.
//
// What a rule calls, with the holder's row:
//   arm(me, w)              every field of `gun` the rule has not written, as a gun fresh in the hand: the feed full,
//                           the trigger in its first mode, the gun in its sheet's `carry`, each word's own fields
//                           written (its `arm`), and the clips the trigger and the feed show. `run` calls it.
//   run(me, w, dt)          one step of the machine: the carry's clock, the act's clock (the feed's `loaded` at its
//                           `done`, the act over at its `length`), each word's `settle`, then every round the trigger
//                           and the action let go this step, each fed, aimed, spread, flown and followed by the
//                           `after` words, put on `fired`
//   pull(me, held, seen?)   the trigger held or let go; `seen`, held, the step the page that holds it drew the other
//                           bodies at, kept on the gun as `seen` for the flight word that puts bodies back there
//                           (hitscan3d's), else null
//   reload(me, w)           the feed's reload, when it has one to play, as an act
//   fed(me, w)              whether a round is there to fire: the feed's `ready`
//   select(me, w)           the trigger's next mode, when it has one, its move as an act
//   play(me, w, role)       any act of the gun's moves (an inspect, a charge), as an act
//   carry(me, w, role)      the gun held in another carry (lowered, aimed, run with), faded in on the page
//   scope(me, w)            each sights word's view that switches (its `toggle`) switched on or off
//   length(w, me, role)     how long a move of the gun's runs
// Each act is refused, doing nothing, while another plays. The acts take only what a rule hands them, never a seat's
// arguments: a seat's message reaches a holder's own act, which checks them and calls these. A role the gun's moves
// have not, a carry that is an act and an act that is a carry throw, naming the gun and the role.
//
// The second path: a gun on a mount of anything else, a mech's arm or a turret's ring, with no hands, no moves and no
// holder. Its entry is the sheet's `mounted`, and a row carries it at any field its rule names, a dotted path `at`
// (`modules.L1`), whose starting value is `{ name }`, the mounted gun's name. It runs the same machine, but for the
// carry, the acts and the moves: its feed's `take` hands back no move, its ledger's rounds have none, and a gun of
// it carries `held`, `was`, `pressed`, `mode`, `pause`, `shots`, `fired`, `seen` and what its words keep. A rule calls,
// with the row and the path:
//   armAt(me, w, at)          as `arm`, for the gun at `at`
//   runAt(me, w, dt, at)      as `run`
//   pullAt(me, at, held, seen?)   as `pull`
//   readyAt(me, w, at)        whether a round may go now: the pause run out and the feed ready
// A gun at `at` that names no mounted gun of the sheet throws, naming the row and the path.
//
// A word's behavior is an object of the functions its stage asks (`Behavior`), each handed `Ctx`: the rule's `w`,
// the holder, `at`, the path of its gun on the row (`gun` for a held gun), `gun`, the gun's fields as they stand now,
// `set(fields)`, which writes fields onto the gun, the gun's entry and name, the word's numbers, `dt`, the seconds of
// the step being run (0 in an act), and `late`, the seconds before the step's end a round goes (0 out of a round). A
// word reads the gun through `gun` and writes it through `set`, never through the row's field, so the same word runs a
// held gun and a mounted one.
//   aim      `line(ctx)` → `{ from, dir }`, where a round starts and the unit way it goes
//   target   `turn(ctx, line)` → the line turned toward what the round is after
//   trigger  `wants(ctx)`: whether the trigger wants a round now (read `gun.held` and `gun.pressed`); `first(ctx)`
//            its first mode; `next(ctx)` the mode after the gun's and the move that turns it there, `{ mode, move }`,
//            or undefined; `shown(ctx)` the gun's clips that show its mode
//   charge   the wind-up before a round may go (barrels spinning up, a shot charging), none for a gun that fires at
//            once: `ready(ctx)` whether it is wound up enough for a round now; `rate?(ctx)`, what the action's rate
//            is multiplied by now (a spin's share), 1 without it; `fired?(ctx)` after each round; `settle?(ctx, dt)`
//            to wind it up or down each step. A round goes only while every charge word is ready.
//   action   `interval(ctx)` → the seconds from one round to the next; `settle?(ctx, dt)`
//   feed     `fill(ctx)` the feed full; `ready(ctx)` whether a round is there to fire; `take(ctx)` → the move the
//            round fires with, the round taken; `reload(ctx)` → the move that reloads it, or undefined when it needs
//            none; `loaded(ctx, role)` an act's `done` passed; `shown(ctx)` the gun's clips that show what it holds;
//            `count(read)` the rounds it holds, for the player to read
//   spread   `turn(ctx, dir, die)` → the way turned, `die` the scene's; `degrees(read)` the cone it throws in now,
//            degrees across, for a reticle; `fired?(ctx)`, `settle?(ctx, dt)`
// `count` and `degrees` are handed `Read`, the gun's fields, entry, name and the word's numbers alone, so the page
// asks them of the row it was sent (`reading`).
//   sights   `line(ctx, line)` → the line the round goes along as far as the holder looks down the sights;
//            `settle(ctx, dt)`; `toggle?(ctx)`, the view the word gives switched on or off (`scope`, below). A gun
//            may give more than one, each handed the line the one before it gave. `sight(w, me)` (below) is the line
//            down the sights
//   flight   `fly(ctx, line, hurt)` → what the round meets, `{ point, normal, what, id? }`, or undefined; its
//            numbers give `range`, metres a round that meets nothing is drawn to, and `speed`, m/s
//   after    `shot(ctx, line, hit)`
// A word of any stage may give `arm?(ctx)`, which writes the starting value of every field it keeps on the holder's
// gun (a spread's bloom, an after's kick), called by `arm` once the feed is full, and `settle?(ctx, dt)`, called each
// step before its rounds go. A word reads its fields as `arm`
// wrote them and never fills in one missing.
// A word the gun gives a stage whose behavior has not the stage's functions throws, naming both. The look's words are
// the browser half's (`guns3d.plugin.ts`).
import type { Row, W } from '#engine/engine.ts'
import type { Wire } from '#engine/browser.ts'
import { mod, modsOf } from '#addons/scenemanager/scenemanager.addon.ts'
import { json } from '#plugins/loader/loader.sim.ts'
import { check as checkMove, type Move } from './guns3d.moves.ts'
import { check as checkSheet, fits, STAGES, type Gun, type Mounted, type Sheet, type Words } from './guns3d.sheet.ts'

export { STAGES }
export type Stage = (typeof STAGES)[number]
export type { Gun, Mounted, Sheet, Words }
// The stages a gun cannot fire without.
const NEEDED: Stage[] = ['aim', 'trigger', 'action', 'feed', 'flight']
// The stages a gun may give more than one word.
const MANY: Stage[] = ['target', 'sights', 'charge', 'spread', 'after']
// What each stage asks of a word's behavior: a word whose behavior has them all may stand in that stage (the guns3d
// workshop offers every such word of the table for it).
export const ASKS: Record<Stage, string[]> = {
  aim: ['line'], target: ['turn'], trigger: ['wants', 'first', 'next', 'shown'], charge: ['ready'], action: ['interval'],
  feed: ['fill', 'ready', 'take', 'reload', 'loaded', 'shown', 'count'], spread: ['turn', 'degrees'], sights: ['line', 'settle'], flight: ['fly'], after: ['shot'],
}

export type Numbers = { sheet: string; hold: number; mods?: Record<string, unknown> }
// A line a round goes along.
export type Line = { from: number[]; dir: number[] }
// What a round met.
export type Hit = { point: number[]; normal: number[]; what: string; id?: number }
// A round on the ledger.
// A round on the ledger: `move` its shot move, a held gun's; a mounted gun's has none.
export type Fired = { id: number; age: number; move?: string; from: number[]; dir: number[]; to: number[]; normal: number[] | null; what: string | null; hit?: number }
// What a word's reading of the gun is handed (`degrees`, `count`): the gun's fields, its entry and name and the word's
// numbers, and nothing of the truth, so the page asks it too.
export type Read = { gun: Record<string, any>; entry: Gun | Mounted; numbers: any; name: string }
// Everything a word's behavior is handed (the header, A word's behavior).
export type Ctx = Read & { w: W; me: Row; at: string; dt: number; late: number; set(fields: Record<string, unknown>): void }
export type Behavior = Record<string, (...args: any[]) => any>

const worldOf = (from: W | Wire) => ('find' in from ? from.world : from.scene.world!)

// `world.guns3d`, checked.
const numbersChecked = new WeakSet<object>()
export function numbersOf(world: Record<string, any>): Numbers {
  const n = world.guns3d as Numbers | undefined
  if (!n) throw new Error('the scene names guns3d but gives no world.guns3d')
  if (numbersChecked.has(n)) return n
  for (const k of Object.keys(n)) if (k !== 'sheet' && k !== 'hold' && k !== 'mods') throw new Error(`world.guns3d has ${k}, which guns3d does not know: its fields are sheet, hold and mods`)
  if (typeof n.sheet !== 'string' || !n.sheet) throw new Error(`world.guns3d.sheet is ${JSON.stringify(n.sheet)}, and it is the sheet's json entry in the loader's catalogue`)
  if (typeof n.hold !== 'number' || !(n.hold > 0)) throw new Error(`world.guns3d.hold is ${JSON.stringify(n.hold)}, and it is the seconds a shot stays on the ledger, above 0`)
  numbersChecked.add(n)
  return n
}

// What has been checked: the sheet and each move, by the object the loader hands, and what each checked move
// was checked as (its gun and role). A file written while the game runs is the loader's same object filled again,
// so whoever is told it was written (the page's loader's `onWritten`) calls `forget`.
const sheets = new WeakSet<object>()
const moves = new WeakMap<object, Set<string>>()

export function forget(file: object) {
  sheets.delete(file)
  moves.delete(file)
  const sheet = file as Partial<Sheet>
  for (const entry of [...Object.values(sheet.guns ?? {}), ...Object.values(sheet.mounted ?? {})]) machines.delete(entry)
}

// The scene's sheet, checked; it throws while it has not landed.
export function sheetOf(from: W | Wire): Sheet {
  const n = numbersOf(worldOf(from))
  const sheet = json(from, n.sheet) as Sheet | undefined
  if (!sheet) throw new Error(`guns3d: the sheet ${n.sheet} has not landed: give its catalogue entry preload`)
  if (!sheets.has(sheet)) {
    checkSheet(sheet)
    sheets.add(sheet)
  }
  return sheet
}

// A gun of the sheet by name.
export function gunOf(from: W | Wire, name: string): Gun {
  const sheet = sheetOf(from)
  const entry = sheet.guns[name]
  if (!entry) throw new Error(`guns3d: no gun ${name} in the sheet: its guns are ${Object.keys(sheet.guns).join(', ')}`)
  return entry
}

// A mounted gun of the sheet by name (the second path).
export function mountedOf(from: W | Wire, name: string): Mounted {
  const sheet = sheetOf(from)
  const entry = sheet.mounted[name]
  if (!entry) throw new Error(`guns3d: no mounted gun ${name} in the sheet: its mounted guns are ${Object.keys(sheet.mounted).join(', ') || 'none'}`)
  return entry
}

// A move of a gun by role, checked as a move and against the gun.
export function moveOf(from: W | Wire, name: string, role: string): Move {
  const sheet = sheetOf(from)
  const entry = gunOf(from, name)
  const file = entry.moves[role]
  if (file === undefined) throw new Error(`guns3d: the gun ${name} has no move ${role}: its moves are ${Object.keys(entry.moves).join(', ')}`)
  const move = json(from, file) as Move | undefined
  if (!move) throw new Error(`guns3d: the gun ${name}'s move ${role}, ${file}, has not landed: give its catalogue entry preload`)
  let as = moves.get(move)
  if (!as) { checkMove(move, file); moves.set(move, (as = new Set())) }
  const key = `${name}\u0000${role}`
  if (!as.has(key)) { fits(sheet, name, role, move); as.add(key) }
  return move
}

// The table of words, made once for each world from the plugins its `behaviors` names.
const tables = new WeakMap<object, Record<string, Behavior>>()
export function behaviorsOf(world: Record<string, any>): Record<string, Behavior> {
  let table = tables.get(world)
  if (!table) tables.set(world, (table = Object.assign({}, ...modsOf<() => Record<string, Behavior>>(world, 'guns3d', 'behaviors').map(f => f()))))
  return table!
}

// The behaviors of a stage's words, each with its numbers, checked: every word delivered, with the stage's functions.
export function stageOf(world: Record<string, any>, entry: Gun | Mounted, name: string, stage: Stage): { word: string; numbers: any; behavior: Behavior }[] {
  const table = behaviorsOf(world)
  const out = Object.entries(entry.words[stage] ?? {}).map(([word, numbers]) => {
    const behavior = table[word]
    if (!behavior) throw new Error(`guns3d has no behavior for the gun ${name}'s ${stage} word ${word}: no plugin world.guns3d.mods.behaviors names delivers it`)
    for (const f of ASKS[stage]) if (typeof behavior[f] !== 'function') throw new Error(`guns3d: the word ${word} is the gun ${name}'s ${stage}, and its behavior has no ${f}, which a ${stage} word needs`)
    return { word, numbers, behavior }
  })
  if (NEEDED.includes(stage) && !out.length) throw new Error(`guns3d: the gun ${name} gives no ${stage} word, and a gun cannot fire without one`)
  if (out.length > 1 && !MANY.includes(stage)) throw new Error(`guns3d: the gun ${name} gives ${out.length} ${stage} words (${out.map(o => o.word).join(', ')}), and a gun has one`)
  return out
}

// What the page reads of a holder's gun through its words: the rounds the feed holds and the cone the spread throws
// in now, degrees across, every spread word's together; `readingMounted` the same of a gun of the second path.
export const reading = (from: Wire, gun: Record<string, any>) => readOf(from, gunOf(from, gun.name), gun)
export const readingMounted = (from: Wire, gun: Record<string, any>) => readOf(from, mountedOf(from, gun.name), gun)
function readOf(from: Wire, entry: Gun | Mounted, gun: Record<string, any>): { count: number; degrees: number } {
  const world = from.scene.world!
  const read = (s: { numbers: any }): Read => ({ gun, entry, numbers: s.numbers, name: gun.name })
  const [feed] = stageOf(world, entry, gun.name, 'feed')
  const degrees = stageOf(world, entry, gun.name, 'spread').reduce((sum, s) => sum + (s.behavior.degrees(read(s)) as number), 0)
  return { count: feed.behavior.count(read(feed)) as number, degrees }
}

// A row's field by a dotted path, a number, as the holder's `aim` names it.
export function aimOf(data: Record<string, any>, path: string, what: string): number {
  let v: any = data
  for (const f of path.split('.')) v = v?.[f]
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`guns3d: ${what}'s ${path} is ${JSON.stringify(v)}, and the holder's aim is the row's field that pitches its body, radians up`)
  return v
}

// The line down the sights of the holder `me`: from its sheet holder's `sight`, the way it aims. The body is the one
// `world.guns3d.mods.body` hands, stood at `pos` and turned `yaw` about up (yaw 0 faces +z); the pivot is in its
// frame, and `at` in the aim frame, the body's turned up by the row's `aim`, as the page places the gun's sight.
export function sight(w: W, me: Row): Line {
  const bodyOf = mod<(w: W, row: Row) => { kind: string; pos: number[]; yaw: number }>(w.world, 'guns3d', 'body')
  if (!bodyOf) throw new Error('guns3d looks down a gun\'s sights from where its holder stands, and the scene names no world.guns3d.mods.body')
  const b = bodyOf(w, me)
  const holder = sheetOf(w).holders[b.kind]
  if (!holder) throw new Error(`guns3d: the ${me.kind} ${me.id} looks down the sights as the holder ${b.kind}, which the sheet's holders have not: ${Object.keys(sheetOf(w).holders).join(', ')}`)
  const a = aimOf(me.data, holder.aim, `the ${me.kind} ${me.id}`)
  const s = Math.sin(b.yaw), c = Math.cos(b.yaw), sa = Math.sin(a), ca = Math.cos(a)
  const turn = (v: number[]) => [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c]
  const pitch = (v: number[]) => [v[0], v[1] * ca + v[2] * sa, -v[1] * sa + v[2] * ca]
  const pivot = turn(holder.sight.pivot)
  const at = turn(pitch(holder.sight.at))
  return { from: [0, 1, 2].map(i => b.pos[i] + pivot[i] + at[i]), dir: turn([0, sa, ca]) }
}

// A gun's fields on the row at the dotted path `at`, and the same written.
function stateAt(me: Row, at: string): Record<string, any> {
  let v: any = me.data
  for (const f of at.split('.')) v = v?.[f]
  return v
}
function putAt(me: Row, at: string, value: Record<string, any>) {
  const fields = at.split('.')
  let o: any = me.data
  for (const f of fields.slice(0, -1)) o = o[f]
  o[fields[fields.length - 1]] = value
}

// The gun a row carries: the path of it on the row, its name and its entry, and whether it is the second path's.
type Holding = { at: string; n: Numbers; entry: Gun | Mounted; name: string; mounted: boolean }

// The gun a holder holds, at its `gun`.
function holding(me: Row, w: W): Holding {
  const g = me.data.gun
  if (!g || typeof g.name !== 'string') throw new Error(`guns3d: the ${me.kind} ${me.id} holds a gun with no name: its prefab's gun is { name }`)
  return { at: 'gun', n: numbersOf(w.world), entry: gunOf(w, g.name), name: g.name as string, mounted: false }
}

// The mounted gun a row carries at `at` (the second path).
function mountedAt(me: Row, w: W, at: string): Holding {
  const g = stateAt(me, at)
  if (!g || typeof g.name !== 'string') throw new Error(`guns3d: the ${me.kind} ${me.id} carries no gun with a name at ${at}: a mounted gun starts as { name }`)
  return { at, n: numbersOf(w.world), entry: mountedOf(w, g.name), name: g.name as string, mounted: true }
}

const ctxOf = (w: W, me: Row, h: Holding, numbers: any, dt: number, late: number): Ctx => ({
  w, me, at: h.at, dt, late, entry: h.entry, numbers, name: h.name,
  get gun() { return stateAt(me, h.at) },
  set(fields: Record<string, unknown>) { putAt(me, h.at, { ...stateAt(me, h.at), ...fields }) },
})

// The context a word of a held gun, or of the mounted gun at `at`, is handed out of a step and out of a round, for
// whoever runs one word alone (the guns3d workshop's stand-in trigger).
export const context = (w: W, me: Row, numbers: any): Ctx => ctxOf(w, me, holding(me, w), numbers, 0, 0)
export const contextAt = (w: W, me: Row, at: string, numbers: any): Ctx => ctxOf(w, me, mountedAt(me, w, at), numbers, 0, 0)

// The fields of the gun `h` written onto it.
const write = (me: Row, h: Holding, fields: Record<string, unknown>) => putAt(me, h.at, { ...stateAt(me, h.at), ...fields })

// A move of the holder's gun that is an act, not a carry.
function act(w: W, name: string, role: string): Move {
  const m = moveOf(w, name, role)
  if (m.loop) throw new Error(`guns3d: the gun ${name}'s move ${role} is a carry (it loops), and it is played as an act`)
  return m
}

// How long a move of the gun's runs.
export function length(w: W, me: Row, role: string): number {
  return moveOf(w, holding(me, w).name, role).length
}

export const arm = (me: Row, w: W) => armOf(me, w, holding(me, w))
export const armAt = (me: Row, w: W, at: string) => armOf(me, w, mountedAt(me, w, at))

// The gun fresh in the hand, or on its mount: the trigger in its first mode, the feed full, every word's fields
// written; a held gun also in its sheet's carry, showing the clips its trigger and feed say.
function armOf(me: Row, w: W, h: Holding) {
  const g = stateAt(me, h.at)
  if (g.mode !== undefined) return
  const [trigger] = stageOf(w.world, h.entry, h.name, 'trigger')
  const [feed] = stageOf(w.world, h.entry, h.name, 'feed')
  const c = (s: { numbers: any }) => ctxOf(w, me, h, s.numbers, 0, 0)
  const fresh = { held: false, was: false, pressed: 0, pause: 0, shots: 0, fired: [], seen: null }
  if (h.mounted) putAt(me, h.at, { ...g, ...fresh })
  else {
    const entry = h.entry as Gun
    const carried = moveOf(w, h.name, entry.carry)
    if (!carried.loop) throw new Error(`guns3d: the gun ${h.name} is carried ${entry.carry} as it comes to the hand, and that move is an act (it does not loop)`)
    putAt(me, h.at, { ...g, ...fresh, carry: entry.carry, carried: entry.carry, carryT: 0, move: '', moveT: 0, act: false, done: false, shown: [] })
  }
  write(me, h, { mode: trigger.behavior.first(c(trigger)) })
  feed.behavior.fill(c(feed))
  for (const stage of STAGES) for (const s of stageOf(w.world, h.entry, h.name, stage)) s.behavior.arm?.(c(s))
  if (!h.mounted) write(me, h, { shown: [...trigger.behavior.shown(c(trigger)), ...feed.behavior.shown(c(feed))] })
}

// An act begun.
function begin(me: Row, role: string) {
  me.data.gun = { ...me.data.gun, move: role, moveT: 0, act: true, done: false }
}

export const pull = (me: Row, held: boolean, seen: number | null) => pullOf(me, 'gun', held, seen)
export const pullAt = (me: Row, at: string, held: boolean, seen: number | null) => pullOf(me, at, held, seen)

function pullOf(me: Row, at: string, held: boolean, seen: number | null) {
  putAt(me, at, { ...stateAt(me, at), held, seen: held ? seen : null })
}

// Whether a round of the mounted gun at `at` may go now: its pause run out and its feed ready.
export function readyAt(me: Row, w: W, at: string): boolean {
  const h = mountedAt(me, w, at)
  armOf(me, w, h)
  const [feed] = stageOf(w.world, h.entry, h.name, 'feed')
  return !(stateAt(me, at).pause > 0) && !!feed.behavior.ready(ctxOf(w, me, h, feed.numbers, 0, 0))
}

// Whether a round is there to fire in the holder's gun: its feed's `ready`.
export function fed(me: Row, w: W): boolean {
  arm(me, w)
  const h = holding(me, w)
  const [feed] = stageOf(w.world, h.entry, h.name, 'feed')
  return !!feed.behavior.ready(ctxOf(w, me, h, feed.numbers, 0, 0))
}

export function reload(me: Row, w: W) {
  arm(me, w)
  if (me.data.gun.act) return
  const h = holding(me, w)
  const [feed] = stageOf(w.world, h.entry, h.name, 'feed')
  const role = feed.behavior.reload(ctxOf(w, me, h, feed.numbers, 0, 0)) as string | undefined
  if (role === undefined) return
  act(w, h.name, role)
  begin(me, role)
}

export function select(me: Row, w: W) {
  arm(me, w)
  if (me.data.gun.act) return
  const h = holding(me, w)
  const [trigger] = stageOf(w.world, h.entry, h.name, 'trigger')
  const next = trigger.behavior.next(ctxOf(w, me, h, trigger.numbers, 0, 0)) as { mode: string; move: string } | undefined
  if (!next) return
  act(w, h.name, next.move)
  begin(me, next.move)
  me.data.gun = { ...me.data.gun, mode: next.mode }
}

export function play(me: Row, w: W, role: string) {
  arm(me, w)
  if (me.data.gun.act) return
  act(w, holding(me, w).name, role)
  begin(me, role)
}

export function carry(me: Row, w: W, role: string) {
  arm(me, w)
  const g = me.data.gun
  if (g.carry === role) return
  const h = holding(me, w)
  const m = moveOf(w, h.name, role)
  if (!m.loop) throw new Error(`guns3d: the gun ${h.name}'s move ${role} is an act (it does not loop), and it is held as a carry`)
  me.data.gun = { ...g, carried: g.carry, carry: role, carryT: 0 }
}

export function scope(me: Row, w: W) {
  arm(me, w)
  const h = holding(me, w)
  for (const s of stageOf(w.world, h.entry, h.name, 'sights')) s.behavior.toggle?.(ctxOf(w, me, h, s.numbers, 0, 0))
}

// Each stage's words with their behaviors, for the gun `h`: made once for each sheet entry and world, and made
// again once `forget` is told its sheet was written.
type Machine = Record<Stage, ReturnType<typeof stageOf>>
const machines = new WeakMap<object, { world: object; m: Machine }>()
function machine(w: W, h: Holding): Machine {
  const kept = machines.get(h.entry)
  if (kept && kept.world === w.world) return kept.m
  const m = Object.fromEntries(STAGES.map(stage => [stage, stageOf(w.world, h.entry, h.name, stage)])) as Machine
  machines.set(h.entry, { world: w.world, m })
  return m
}

export const run = (me: Row, w: W, dt: number) => runOf(me, w, dt, holding(me, w))
export const runAt = (me: Row, w: W, dt: number, at: string) => runOf(me, w, dt, mountedAt(me, w, at))

function runOf(me: Row, w: W, dt: number, h: Holding) {
  armOf(me, w, h)
  const m = machine(w, h)
  const c = (s: { numbers: any }) => ctxOf(w, me, h, s.numbers, dt, 0)
  const get = () => stateAt(me, h.at)
  // a held gun's carry's clock, and its act's: done at its `done`, over at its `length`
  if (!h.mounted) {
    write(me, h, { carryT: get().carryT + dt })
    const g = get()
    if (g.move) {
      const move = act(w, h.name, g.move)
      const moveT = g.moveT + dt
      write(me, h, { moveT })
      if (!g.done && moveT >= move.done) {
        write(me, h, { done: true })
        m.feed[0].behavior.loaded(c(m.feed[0]), g.move)
      }
      if (moveT >= move.length) write(me, h, { move: '', moveT: 0, act: false })
    }
  }
  // the ledger aged, and each word settled
  if ((get().fired as Fired[]).length) write(me, h, { fired: (get().fired as Fired[]).map(f => ({ ...f, age: f.age + dt })).filter(f => f.age <= h.n.hold) })
  for (const stage of STAGES) for (const s of m[stage]) s.behavior.settle?.(c(s), dt)
  // the rounds this step lets go
  if (!get().held) write(me, h, { pressed: 0 })
  let pause = get().pause - dt
  const trig = m.trigger[0], action = m.action[0], feed = m.feed[0]
  const charged = () => m.charge.every(s => s.behavior.ready(c(s)))
  const rate = () => m.charge.reduce((k, s) => k * (s.behavior.rate ? (s.behavior.rate(c(s)) as number) : 1), 1)
  while (!get().act && pause <= 0 && trig.behavior.wants(c(trig)) && charged() && feed.behavior.ready(c(feed))) {
    fire(me, w, h, m, dt, -pause)
    for (const s of m.charge) s.behavior.fired?.(c(s))
    pause += action.behavior.interval(c(action)) / rate()
  }
  // a pause is never banked: the loop ends with it above 0 while a round is wanted, and what is left under 0 once
  // nothing wants one is let go
  write(me, h, { pause: Math.max(pause, 0), was: get().held })
  // a held gun's clips that show the trigger's mode and what the feed holds, which the page poses under the moves
  if (h.mounted) return
  const shown = [...trig.behavior.shown(c(trig)), ...feed.behavior.shown(c(feed))] as string[]
  if (shown.join('|') !== (get().shown ?? []).join('|')) write(me, h, { shown })
}

// One round: fed, aimed, spread, flown, followed, and put on the ledger, `late` seconds into its step's end.
function fire(me: Row, w: W, h: Holding, m: ReturnType<typeof machine>, dt: number, late: number) {
  const c = (s: { numbers: any }) => ctxOf(w, me, h, s.numbers, dt, late)
  const get = () => stateAt(me, h.at)
  const role = m.feed[0].behavior.take(c(m.feed[0])) as string | undefined
  // a held gun's round plays its shot move; a mounted one's plays none
  if (!h.mounted) {
    const shot = moveOf(w, h.name, role!)
    if (shot.loop) throw new Error(`guns3d: the gun ${h.name} fires with its move ${role}, which is a carry (it loops)`)
    if (shot.length > h.n.hold) throw new Error(`guns3d: the gun ${h.name}'s shot ${role} runs ${shot.length} s, longer than world.guns3d.hold, ${h.n.hold} s, so the page could not play it through`)
  }
  write(me, h, { pressed: get().pressed + 1, shots: get().shots + 1 })
  let line = m.aim[0].behavior.line(c(m.aim[0])) as Line
  for (const s of m.target) line = s.behavior.turn(c(s), line)
  for (const s of m.sights) line = s.behavior.line(c(s), line)
  let dir = line.dir
  for (const s of m.spread) {
    dir = s.behavior.turn(c(s), dir, () => w.die())
    s.behavior.fired?.(c(s))
  }
  line = { from: line.from, dir }
  const hit = m.flight[0].behavior.fly(c(m.flight[0]), line, { damage: h.entry.damage, by: me.id }) as Hit | undefined
  for (const s of m.after) s.behavior.shot(c(s), line, hit)
  const range = rangeOf(m.flight[0].numbers, h.name)
  const to = hit ? hit.point : line.from.map((v, i) => v + line.dir[i] * range)
  const entry: Fired = { id: get().shots, age: late, from: line.from, dir: line.dir, to, normal: hit?.normal ?? null, what: hit?.what ?? null }
  if (!h.mounted) entry.move = role
  if (hit?.id !== undefined) entry.hit = hit.id
  write(me, h, { fired: [...get().fired, entry] })
}

// How far a round's line is drawn when it meets nothing: its flight word's `range`.
function rangeOf(numbers: any, name: string): number {
  const r = numbers?.range
  if (typeof r !== 'number' || !(r > 0)) throw new Error(`guns3d: the gun ${name}'s flight word gives the range ${JSON.stringify(r)}, and a round's line needs its metres`)
  return r
}
