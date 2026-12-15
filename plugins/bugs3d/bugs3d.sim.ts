// bugs3d: bugs that fly about where they live and land on what the scene's mods hand them. A bug is a row; what it is
// is its entry in the game's bug sheet: the items it is drawn as, how it flies, perches and takes fright. Nothing in
// bugs3d knows one bug from another, and it builds no bug's shape: every bug is an item (`bugs3d.plugin.ts`, its
// `items` mod), the library's kit kind of it. This is its server half: the sheet, the row and `fly`, which a game's
// rule calls each step. The browser half draws each bug as its item, posed by its clips.
//
// The sheet, a `json` entry of the scene's catalogue, `preload`ed, named by `world.bugs3d.sheet` (`Sheet`):
//   { "bugs": { "<bug>": { items, flight, perch, scare } }, "swarms"?: { … }, "webs"?: { … } }
//   items   { <state>: <item> }: the item it is drawn as in each state its row takes (`fly`, `land`, `perch`, and
//           `caught` in a scene with webs), every
//           one a name of the `items` mod's plugin (`world.item3d.items`); its shape, its colours, its wings and the
//           way they swing are the item's
//   flight  { speed, turn, near, range, height, every, bob, bobs, hover, toward }: it flies `speed` metres a second,
//           turning at most `turn` radians a second toward where it is going; within `near` metres of it, it chooses
//           somewhere new and hovers there `hover` `[least, most]` seconds, still and turning toward the new place, before
//           it flies on (a fast `speed`, a high `turn` and a hover are a dart: a burst, a sudden stop, a sharp turn);
//           where new is as `toward`'s one word says: `{ "home": {} }`, a point within `range` metres of its `home` across the
//           ground, `height` `[low, high]` metres over the ground; `{ "guides": {} }`, one of the guide points the
//           scene's `guides` mods hand within `range` of home; `{ "led": {} }`, nowhere of its own: it keeps to the
//           `aim` its brain writes (npc3d's `swarm` body, `bugs3d.npc3d.ts`), and circles where it is before it is
//           given one; `every` `[least, most]` seconds of flight before it
//           looks for somewhere to land; it rises and falls `bob` metres, `bobs` times a second
//   perch   { speed, turn, reach, flat, tries, stay, again }: landing it flies `speed` metres a second, turning at
//           most `turn` radians a second; within `reach` metres of the spot it is on it; a spot whose way out has an up
//           of less than `flat` (1 level, 0 a wall) is passed over; it tries `tries` spots before flying on; it stays
//           `stay` `[least, most]` seconds; `again`'s one word says where it lands each time after the first:
//           `{ "any": {} }`, a spot chosen afresh; `{ "same": {} }`, the spot it first landed on (its `haunt`)
//   scare   { reach }: perched, a row of a kind `world.bugs3d.scare` names within `reach` metres of it puts it to flight
// Every `[least, most]` is rolled with the scene's die (`world.seed`), evenly between the two. Every field of `flight`
// and `perch` is given, and no other; a missing or extra one, or a word bugs3d does not have, throws naming the bug.
// Checked once a sheet.
//
// The sheet's `swarms`, `{ "<species>": { flight, perch, scare, move, items } }`: bugs that come thousands at a time,
// each species flown as a whole by its swarm's row and carried out member by member on the page's GPU
// (`swarm.ts`). `flight`, `perch` and `scare` are a bug's, read by the same `fly` (the swarm's row flies, lands,
// rests and takes fright as a butterfly does, and its members follow it), given by a species whose row a rule leads
// (`lead`) and by no other: an ants' row stays at home, its members walking about it by themselves. `move` is one word, how each member
// moves (`moves.ts`: `flock`, `trail`, or one a mod delivers), and `items` `{ <state>: <item> }` the item a member
// is drawn as in each state its move puts it in that it is seen in (`swarm.ts`); a member in a state it names no item
// for is not drawn. A word's numbers are all given; a missing one throws, naming the species, the word and the field,
// and so does a state its move never puts a member in.
//
// A bug's row, of any kind `world.bugs3d.kinds` names:
//   bug     the sheet's name for it
//   home    [x, y, z] metres: where it lives; its y is the ground under it
//   pos     [x, y, z] metres: where it is
//   head    [x, y, z]: the way its head points, of length 1
//   up      [x, y, z]: the way its back faces, of length 1, square to `head`
//   state   'fly', 'land' (flying to a spot) or 'perch'
//   aim     [x, y, z] metres where it is flying to, or null before it has chosen
//   spot    [x, y, z]: the way out of the surface it is landing on or perched on, or null
//   tired   seconds of flight left before it looks for a spot, or null before it is rolled
//   rest    seconds left perched
//   t       seconds it has flown, which its rise and fall goes by
//   phase   where in its item's clips it is, radians of a swing, or null before it is rolled
//   on      the thing it is landing on or perched on, `{ <word>: { … } }` as a `perches` mod handed it, or null
//   hover   seconds left hovering where it is, 0 when it is not
//   haunt   `{ at, normal, on }`, the spot a bug whose `perch.again` is `same` first landed on, or null
// A bug's prefab gives every field; an `actors` entry gives `bug`, `home` and `pos`.
//
// The sheet's `webs`, `{ "<web>": { holds, radii, hub, free, scaffold, capture, pace, catch, look } }`: orb webs,
// each worked out whole, with its building, from these numbers, its row and the things bugs land on (`web.ts`, which
// says what each number does), every field given and no other, checked once a sheet. `catch` `{ thick }`: a finished
// web holds a bug whose step goes through it within its frame, `thick` metres through. `look` `{ silk, opacity,
// spider: { walk, still } }`: the page's, its threads' colour and opacity, and the items the spider is drawn as,
// walking while it builds and still once the web is finished. A web's row, of any kind `world.bugs3d.webs` names:
//   web     the sheet's name of it
//   pos     [x, y, z] metres: its hub
//   yaw     radians: its sheet faces (sin yaw, 0, cos yaw)
//   floor   the height of the ground under it, which it holds by as it holds by a thing's face
//   spun    seconds of its building played
//   done    whether it is finished: true from the scene or the dev page, it is finished at once, with no step run
// A web's prefab gives every field; an `actors` entry gives `web`, `pos`, `yaw` and `floor`. A game's rule calls
// `spin(me, w, dt)` each step for each of its web rows. A bug a finished web holds is `caught`, at the point its step
// went through the web, and moves no more: nothing scares, flies or lands it.
//
// A swarm's row, of any kind `world.bugs3d.swarms` names: a bug's fields, written by `lead` as `fly` writes a
// bug's (its `pos` where the swarm is going, its `state` what it is doing, `on` what it lands on), and
//   swarm   the sheet's name of its species
//   range   metres across the ground no member goes beyond its `home`
//   count   how many members
//   seed    the whole number every member's start and landing spot is rolled from
//   hold    a state name every member is held in, laid in rows at `home` and moving not at all (a gallery), or
//           null
// A swarm's prefab gives every field; an `actors` entry gives `swarm`, `home`, `pos`, `range`, `count`, `seed`.
//
// `world.bugs3d`:
//   sheet   the catalogue's name of the bug sheet
//   kinds   the kinds whose rows are bugs
//   swarms  the kinds whose rows are swarms
//   cap     the most swarm members the page holds, every swarm together
//   catch   the most steps a page runs its swarms in one frame, catching up with the steps it has been sent
//   scare   the kinds whose rows put a perched bug to flight, by their `pos`
//   webs    the kinds whose rows are webs ([] for none)
//   blind   true: the bugs evaluate no shapes3d shapes: `perches` hands nothing, a swarm asks no `solids`
//           (`swarm.ts`), its members meeting the floor alone, and a web, which hangs from shapes, is not spun, holds
//           no bug and is not drawn; false: as the mods hand them
//   still   the states a bug is drawn in posed as it was the moment it took the state, and no further (`caught`)
//   mods    what bugs land on (`addons/scenemanager`'s mods):
//             perches    many, the server's: `(w) → Solid[]`, the things a bug may land on, each `{ <word>: { … } }`
//             behaviors  many: `() → { <word>: Behavior }`, where a bug lands on a thing of each word, `spot(shape, u,
//                        v)` → `Spot`, a point of its surface for two numbers from 0 to 1 and the way out there, and
//                        where a web's thread meets it, `meet(shape, from, dir, far)` → `{ t, normal }` or undefined, a
//                        web's hold; a later one's word takes the place of an earlier one's
//             guides     many, the server's: `(w) → Guide[]`, `{ at }`, the points a bug whose `flight.toward` is
//                        `guides` flies to; with none named such a bug throws, naming the key
//             paths      many, the page's: `(w) → Path[]`, crowd3d's `{ points }`, the ways a `trail` follows, asked
//                        with a `w` that holds `world` and `all(kind)` of the rows the page is sent, and nothing else
//             solids     one, the page's: `(plugins) → { glsl, uniforms }`, what is in a swarm member's way on the
//                        GPU, its GLSL defining gpgpu3d's `gpLine`, `gpCount`, `gpThing` and `gpPushOf`
//                        (`gpgpu3d.bugs3d.ts`); with none named a member meets the floor, its home's height, alone
//             items      one, the page's: what every bug is drawn as (`bugs3d.plugin.ts`, item3d's `item3d.bugs3d.ts`)
//           shapes3d delivers perches, behaviors, guides and paths (`shapes3d.bugs3d.ts`). With no `perches` named, a
//           bug never lands. A thing of a word no behavior is delivered for throws, naming the word. `behaviors`
//           also delivers move words for swarms, laid over bugs3d's own.
//
// bugs3d moves nothing by itself: it has no kind and no rule. A game's rule calls `fly(me, w, dt)` each step for each
// of its bug rows, and `lead(me, w, dt)` for each of its swarm rows.
import type { Kind, Row, W } from '#engine/engine.ts'
import { json } from '#plugins/loader/loader.sim.ts'
import { modsOf } from '#addons/scenemanager/scenemanager.addon.ts'
import * as math from '#plugins/math/math.sim.ts'
import { needs, oneWord, speciesWords, wordsOf } from './words.ts'
import { through, weave, WEB, type Woven, type WebEntry } from './web.ts'

export type V = [number, number, number]
export type Range = [number, number]
export type Flight = { speed: number; turn: number; near: number; range: number; height: Range; every: Range; bob: number; bobs: number; hover: Range; toward: Record<string, Record<string, never>> }
export type Bug = {
  items: Record<string, string>
  flight: Flight
  perch: { speed: number; turn: number; reach: number; flat: number; tries: number; stay: Range; again: Record<string, Record<string, never>> }
  scare: { reach: number }
}
// What a bug or a swarm's row flies by.
export type Flies = Pick<Bug, 'flight' | 'perch' | 'scare'>
// A swarm species.
export type Species = Partial<Flies> & { move: Record<string, Record<string, any>>; items: Record<string, string> }
export type Sheet = { bugs: Record<string, Bug>; swarms?: Record<string, Species>; webs?: Record<string, WebEntry> }
export type Guide = { at: V }

// A thing a bug may land on, `{ <word>: { … } }`, and where a bug lands on one of a word.
export type Solid = Record<string, any>
export type Spot = { at: V; normal: V }
export type Behavior = { spot: (shape: any, u: number, v: number) => Spot; meet: (shape: any, from: V, dir: V, far: number) => { t: number; normal: number[] } | undefined }
export type Behaviors = Record<string, Behavior>

const add = (a: V, b: V, s = 1): V => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s]
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const len = (a: V) => math.hypot(a[0], a[1], a[2])
const unit = (a: V): V => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l] }

// `v` turned about the unit `axis` by `by` radians.
function rotate(v: V, axis: V, by: number): V {
  const c = math.cos(by), s = math.sin(by)
  return add(add([v[0] * c, v[1] * c, v[2] * c], cross(axis, v), s), axis, dot(axis, v) * (1 - c))
}

// `h` turned toward `w` by at most `by` radians, both of length 1. Heading straight away, it turns over its own up.
function toward(h: V, w: V, by: number, up: V): V {
  const angle = math.acos(Math.max(-1, Math.min(1, dot(h, w))))
  if (angle < 1e-9) return h
  const c = cross(h, w)
  const axis = len(c) > 1e-9 ? unit(c) : unit(cross(h, up))
  return unit(rotate(h, axis, Math.min(by, angle)))
}

// `up` made square to `head`, or, when the two lie along each other, a way square to `head`.
function square(head: V, up: V): V {
  const u = sub(up, [head[0] * dot(up, head), head[1] * dot(up, head), head[2] * dot(up, head)])
  if (len(u) > 1e-6) return unit(u)
  const side = len(cross(head, [1, 0, 0])) > 1e-6 ? cross(head, [1, 0, 0]) : cross(head, [0, 0, 1])
  return unit(side)
}

export function entry(sheet: Sheet, sheetName: string, bug: string): Bug {
  const b = sheet.bugs[bug]
  if (!b) throw new Error(`bugs3d: the sheet ${sheetName} has no bug ${bug}`)
  checkFlies(sheet, sheetName)
  return b
}

const FLIGHT = ['speed', 'turn', 'near', 'range', 'height', 'every', 'bob', 'bobs', 'hover', 'toward']
const PERCH = ['speed', 'turn', 'reach', 'flat', 'tries', 'stay', 'again']
const AGAIN = ['any', 'same']

// Every bug's and every flown species' `flight` and `perch` of the sheet: every field there and no other, and `again`
// one word bugs3d has. Once a sheet.
const fliesChecked = new WeakMap<object, true>()
export function checkFlies(sheet: Sheet, sheetName: string) {
  if (fliesChecked.has(sheet)) return
  const all: [string, Partial<Flies>][] = [
    ...Object.entries(sheet.bugs).map(([n, b]) => [`the sheet ${sheetName}'s bug ${n}`, b] as [string, Partial<Flies>]),
    ...Object.entries(sheet.swarms ?? {}).filter(([, s]) => s.flight || s.perch).map(([n, s]) => [`the sheet ${sheetName}'s swarm ${n}`, s] as [string, Partial<Flies>]),
  ]
  for (const [what, b] of all) {
    needs(b.flight, `${what}.flight`, FLIGHT)
    needs(b.perch, `${what}.perch`, PERCH)
    const [word] = oneWord(b.perch!.again, `${what}.perch.again`)
    if (!AGAIN.includes(word)) throw new Error(`${what}.perch.again is ${word}, and bugs3d lands again on ${AGAIN.join(' or ')}`)
  }
  fliesChecked.set(sheet, true)
}

// A swarm species of the sheet.
export function species(sheet: Sheet, sheetName: string, name: string): Species {
  if (!sheet.swarms) throw new Error(`bugs3d: the sheet ${sheetName} has no swarms, and a swarm names ${name}`)
  const s = sheet.swarms[name]
  if (!s) throw new Error(`bugs3d: the sheet ${sheetName} has no swarm species ${name}`)
  return s
}

// Every swarm species of the sheet checked against the words the scene has (bugs3d's own and those
// `world.bugs3d.mods.behaviors` delivers): its move and every number it reads, and its items. Once a sheet.
const checkedSheets = new WeakMap<object, true>()
export function checkSwarms(world: Record<string, any>, sheet: Sheet, sheetName: string) {
  if (checkedSheets.has(sheet)) return
  const table = wordsOf(world)
  for (const [name, sp] of Object.entries(sheet.swarms ?? {})) speciesWords(table, sp, `the sheet ${sheetName}'s swarm ${name}`)
  checkedSheets.set(sheet, true)
}

const roll = (w: W, r: Range) => r[0] + (r[1] - r[0]) * w.die()

// Where a bug goes next, by the one word of its `flight.toward`.
const towards: Record<string, (w: W, me: Row, b: Flies) => V> = {
  // within `range` of home across the ground, `height` over it
  home(w, me, b) {
    const home = me.data.home as V
    const r = b.flight.range * Math.sqrt(w.die()), a = 2 * Math.PI * w.die()
    return [home[0] + r * math.cos(a), home[1] + roll(w, b.flight.height), home[2] + r * math.sin(a)]
  },
  // where its brain last said, `aim` (an npc3d body's `go`), or where it is before it has said
  led(_w, me) {
    return [...(me.data.aim ?? me.data.pos)] as V
  },
  // one of the guide points the scene's `guides` mods hand, within `range` of home across the ground
  guides(w, me, b) {
    const named = modsOf<(w: W) => Guide[]>(w.world, 'bugs3d', 'guides')
    if (!named.length) throw new Error(`bugs3d: ${me.kind} ${me.id} flies toward guides, and the scene names no world.bugs3d.mods.guides`)
    const home = me.data.home as V
    const near = named.flatMap(f => f(w)).filter(g => math.hypot(g.at[0] - home[0], g.at[2] - home[2]) <= b.flight.range)
    if (!near.length) throw new Error(`bugs3d: ${me.kind} ${me.id} flies toward guides, and no guide point is within its range, ${b.flight.range} metres of its home`)
    return [...near[Math.min(near.length - 1, Math.floor(w.die() * near.length))].at] as V
  },
}

function wander(w: W, me: Row, b: Flies): V {
  const [word] = oneWord(b.flight.toward, `${me.kind} ${me.id}'s flight.toward`)
  const to = towards[word]
  if (!to) throw new Error(`bugs3d: ${me.kind} ${me.id}'s flight.toward is ${word}, and bugs3d flies toward home, guides or led`)
  return to(w, me, b)
}

// Every thing the scene's mods hand a bug to land on, each with its word's behavior.
export function perches(w: W): { b: Behavior; shape: any; solid: Solid }[] {
  if (w.world.bugs3d.blind) return []
  const solids = modsOf<(w: W) => Solid[]>(w.world, 'bugs3d', 'perches').flatMap(f => f(w))
  const behaviors: Behaviors = Object.assign({}, ...modsOf<() => Behaviors>(w.world, 'bugs3d', 'behaviors').map(f => f()))
  return solids.map(s => {
    const word = Object.keys(s)[0]
    const b = behaviors[word]
    if (!b) throw new Error(`bugs3d has no behavior for a perch of the word ${word}: no plugin world.bugs3d.mods.behaviors names delivers it`)
    return { b, shape: s[word], solid: s }
  })
}

// A spot to land on within its range: each of `tries` a thing and a point of it rolled, the first flat enough taken.
function choose(w: W, me: Row, b: Flies): { spot: Spot; solid: Solid } | undefined {
  const [again] = oneWord(b.perch.again, `${me.kind} ${me.id}'s perch.again`)
  const h = me.data.haunt
  if (again === 'same' && h) return { spot: { at: [...h.at] as V, normal: [...h.normal] as V }, solid: h.on }
  const all = perches(w)
  if (!all.length) return undefined
  const home = me.data.home as V
  for (let i = 0; i < b.perch.tries; i++) {
    const p = all[Math.min(all.length - 1, Math.floor(w.die() * all.length))]
    const s = p.b.spot(p.shape, w.die(), w.die())
    if (s.normal[1] < b.perch.flat) continue
    if (math.hypot(s.at[0] - home[0], s.at[2] - home[2]) > b.flight.range) continue
    return { spot: s, solid: p.solid }
  }
  return undefined
}

const scared = (w: W, me: Row, b: Flies) =>
  (w.world.bugs3d.scare as string[]).some(k => w.all(k).some(r => len(sub(r.data.pos as V, me.data.pos as V)) <= b.scare.reach))

// A bug's rule: each step it flies, lands or waits as `fly` has it, and nothing controls it. A game hands it out under
// its own kind's name, or takes it through `bugs3d.scenemanager.ts`'s `kinds()` (world3d's bugs, `world3d.scene.json`).
export const bug: Kind = {
  tick(me, dt, w) {
    fly(me, w, dt)
  },
}

// One step of a bug: perched it waits, or flies off when its time is up or something comes near; flying it heads for
// where it is going, rising and falling as it goes, and when it tires it picks a spot and lands on it.
export function fly(me: Row, w: W, dt: number) {
  const p = w.world.bugs3d
  if (me.data.state === 'caught') return
  const sheet = json(w, p.sheet) as Sheet
  const was = [...me.data.pos] as V
  flies(me, w, dt, entry(sheet, p.sheet, me.data.bug))
  if (p.blind) return
  for (const k of p.webs as string[]) for (const web of w.all(k)) {
    if (!web.data.done) continue
    const at = through(woven(w, web), webOf(sheet, p.sheet, web.data.web).catch.thick, was, me.data.pos)
    if (!at) continue
    me.data.state = 'caught'
    me.data.pos = at
    me.data.aim = null
    me.data.spot = null
    me.data.on = null
    me.data.hover = 0
    return
  }
}

// A web of the sheet, every web's numbers checked once a sheet.
const websChecked = new WeakMap<object, true>()
export function webOf(sheet: Sheet, sheetName: string, name: string): WebEntry {
  if (!websChecked.has(sheet)) {
    for (const [n, e] of Object.entries(sheet.webs ?? {})) {
      const what = `the sheet ${sheetName}'s web ${n}`
      needs(e, what, WEB)
      needs(e.holds, `${what}.holds`, ['count', 'reach', 'frame'])
      needs(e.hub, `${what}.hub`, ['radius', 'loops'])
      needs(e.capture, `${what}.capture`, ['edge', 'apart', 'wide', 'drop'])
      needs(e.pace, `${what}.pace`, ['lay', 'walk'])
      needs(e.catch, `${what}.catch`, ['thick'])
      needs(e.look, `${what}.look`, ['silk', 'opacity', 'spider'])
      needs(e.look.spider, `${what}.look.spider`, ['walk', 'still'])
    }
    websChecked.set(sheet, true)
  }
  const e = sheet.webs?.[name]
  if (!e) throw new Error(`bugs3d: the sheet ${sheetName} has no web ${name}`)
  return e
}

// A web row's web, worked out once for its numbers, its hub, facing and floor, over the things bugs land on, which
// stand still. `w` needs only `world` and `all`, so the page asks with the rows it is sent.
const wovens = new WeakMap<object, Map<string, Woven>>()
export function woven(w: W, row: Row): Woven {
  const p = w.world.bugs3d
  let made = wovens.get(w.world)
  if (!made) wovens.set(w.world, (made = new Map()))
  const d = row.data
  const key = `${row.id}|${d.web}|${d.pos}|${d.yaw}|${d.floor}`
  let wv = made.get(key)
  if (!wv) {
    const sheet = json(w, p.sheet) as Sheet
    const meets = perches(w).map(q => {
      if (typeof q.b.meet !== 'function') throw new Error(`bugs3d: a web's thread has nothing to meet a perch of the word ${Object.keys(q.solid)[0]}: no plugin world.bugs3d.mods.behaviors names delivers its meet`)
      return (from: V, dir: V, far: number) => q.b.meet(q.shape, from, dir, far)
    })
    wv = weave(d.web, webOf(sheet, p.sheet, d.web), d.pos as V, d.yaw, d.floor, meets)
    made.set(key, wv)
  }
  return wv
}

// One step of a web: its building played on, finished at once when its row says `done`.
export function spin(me: Row, w: W, dt: number) {
  if (w.world.bugs3d.blind) return
  const total = woven(w, me).total
  if (me.data.done) { me.data.spun = total; return }
  me.data.spun = Math.min(total, me.data.spun + dt)
  if (me.data.spun >= total) me.data.done = true
}

// One step of a swarm's row: its species flies it as a bug is flown (`fly`), and the page's GPU moves its members
// after it. A swarm held (`hold`) does not fly.
export function lead(me: Row, w: W, dt: number) {
  const p = w.world.bugs3d
  const sheet = json(w, p.sheet) as Sheet
  checkSwarms(w.world, sheet, p.sheet)
  checkFlies(sheet, p.sheet)
  const sp = species(sheet, p.sheet, me.data.swarm)
  for (const k of ['flight', 'perch', 'scare'] as const) if (!sp[k]) throw new Error(`bugs3d: the sheet ${p.sheet}'s swarm ${me.data.swarm} has no ${k}, and ${me.kind} ${me.id}'s rule leads it`)
  if (me.data.hold !== null) return
  flies(me, w, dt, sp as Flies)
}

function flies(me: Row, w: W, dt: number, b: Flies) {
  const d = me.data
  d.phase ??= 2 * Math.PI * w.die()
  if (d.state === 'perch') {
    d.rest -= dt
    if (d.rest > 0 && !scared(w, me, b)) return
    d.state = 'fly'
    d.head = d.spot
    d.up = square(d.head, d.up)
    d.spot = null
    d.on = null
    d.aim = wander(w, me, b)
    d.tired = roll(w, b.flight.every)
    return
  }
  d.aim ??= wander(w, me, b)
  d.tired ??= roll(w, b.flight.every)
  if (d.state === 'fly') {
    d.tired -= dt
    if (d.tired <= 0) {
      const s = choose(w, me, b)
      if (s) {
        d.state = 'land'
        d.hover = 0
        d.aim = s.spot.at
        d.spot = s.spot.normal
        d.on = s.solid
      } else d.tired = roll(w, b.flight.every)
    } else if (len(sub(d.aim, d.pos)) < b.flight.near) {
      d.aim = wander(w, me, b)
      d.hover = roll(w, b.flight.hover)
    }
    // hovering: still where it is, turning toward where it goes next
    if (d.hover > 0) {
      d.hover = Math.max(0, d.hover - dt)
      const to = sub(d.aim, d.pos)
      if (len(to) > 1e-9) d.head = toward(d.head, unit(to), b.flight.turn * dt, d.up)
      d.up = square(d.head, [0, 1, 0])
      return
    }
  }
  const landing = d.state === 'land'
  const speed = landing ? b.perch.speed : b.flight.speed, turn = landing ? b.perch.turn : b.flight.turn
  const to = sub(d.aim, d.pos)
  if (landing && len(to) <= Math.max(b.perch.reach, speed * dt)) {
    d.state = 'perch'
    if (oneWord(b.perch.again, `${me.kind} ${me.id}'s perch.again`)[0] === 'same' && !d.haunt) d.haunt = { at: [...d.aim], normal: [...d.spot], on: d.on }
    d.pos = [...d.aim]
    d.up = d.spot
    const flat = sub(d.head, [d.spot[0] * dot(d.head, d.spot), d.spot[1] * dot(d.head, d.spot), d.spot[2] * dot(d.head, d.spot)])
    d.head = len(flat) > 1e-6 ? unit(flat) : square(d.spot, [0, 0, 1])
    d.rest = roll(w, b.perch.stay)
    return
  }
  const head = toward(d.head, unit(to), turn * dt, d.up)
  d.t += dt
  // the rise and fall, `bob` metres high, `bobs` times a second: its speed up and down at this moment
  const rise = landing ? 0 : b.flight.bob * Math.PI * b.flight.bobs * math.cos(2 * Math.PI * b.flight.bobs * d.t)
  const pos = add(add(d.pos, head, speed * dt), [0, rise * dt, 0])
  if (!landing) pos[1] = Math.max(pos[1], d.home[1] + b.flight.height[0])
  d.pos = pos
  d.head = head
  d.up = square(head, [0, 1, 0])
}
