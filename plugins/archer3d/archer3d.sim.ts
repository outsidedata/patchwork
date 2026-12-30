// archer3d: a body that draws a bow and shoots it. The body is played by the plugin that plays it, the arrow is flown
// by the plugin that flies rounds, and archer3d is what stands between them: which part of a shot an archer is in, how
// far the bow is drawn, which of its draws an arrow leaves with, and when. The page half (`archer3d.plugin.ts`) bends
// the bow and draws the arrows.
//
// The numbers. `world.archer3d`:
//   sheet  the archery file's `json` entry in the loader's catalogue, with `preload`
//   mods   `body`    `(w, me)` → `Body` (below), the archer's body: the motions it plays and the keys that start them
//                    (`motion3d.archer3d.ts`);
//          `eye`     `(w, me)` → `{ from, dir }`, the line the player looks along (`chasecamera3d.archer3d.ts`);
//          `loose`   `(w)` → `Loose` (below), what flies an arrow (`volley3d.archer3d.ts`);
//          `rounds` and `carried`, the page's, the arrows in the air and the bow in the hands (`archer3d.plugin.ts`).
//          The scene names each; one missing throws, naming it.
// A field of `world.archer3d` that is neither throws, naming it.
//
// The archery file, `{ bows: { <name>: bow } }`. A bow, metres and seconds, places on it in the kit's frame (x the
// bow's right, y the way it shoots, z up):
//   item     the bow's item, one of item3d's
//   grip     `{ at, turn }`: where the hand holds it, `turn` degrees (XYZ) in the item's frame; what it is aimed by
//   string   `{ relaxed, full, hand }`: the middle of the string at rest and at full draw, and `hand` `{ at, turn }`,
//            where the wrist of the hand that draws it is, `at` metres off the string's middle and `turn` degrees (XYZ)
//            in the item's frame, for the body to reach
//   motions  `{ equip, ready, draw, drawn, loose, disarm }`: the motion of the body's upper half that is each state
//   keys     `{ out, draw, loose, drop, away }`: the key that starts each
//   drops    motions of the body that drop a draw, and that none begins in
//   draws    `[{ t, flight, damage }]`: `t` seconds after the bow is drawn, the first 0 and each later than the one
//            before; an arrow let go leaves by the last whose `t` has passed
//   nock     [right, up, ahead] of the way the archer looks, from its feet: where an arrow leaves from. Kept inside the
//            body, so nothing stands between the archer and its arrow
//   range    how far along the line the player looks what it covers is looked for
//   arrow    `{ model, sink, stand, from }`: the loader's `model`, its tail at its zero, itself along −z and its `tip`
//            an empty; how deep it goes into what it meets; the seconds it stands there; and the seconds into a draw it
//            is put on the string
//   bend     `{ clip, seconds, from, over }`: the item's own clip that draws it, how long that is, the seconds into a
//            draw it begins and the seconds it takes
// A field that is none of these, one missing, or a motion, a key or a flight nothing gives throws, naming the bow and
// the field; an item or a clip does on the page.
//
// The archer. A row is an archer while it carries `bow`, its starting value in its kind's prefab: `{ name }`. The rest
// is archer3d's:
//   state  `away`, or the one of `motions` its upper half plays now
//   t      seconds in it
//   held   the draw held
//   shots  the arrows it has let go: with the row's id, the name of the last
//
// What a rule calls, with the archer's row:
//   pull(me, held)  the draw held or let go
//   drop(me, w)     the draw let go of with nothing shot, whatever the bow has reached
//   stow(me, w)     the bow taken out while it is away, put away while it is ready, else nothing
//   run(me, w, dt)  one step, after the body has been played. A draw held while the bow is ready begins one. Let go of
//                   before the bow is drawn, or in one of `drops`, it is dropped and nothing leaves; let go of drawn,
//                   one arrow leaves, from `nock` toward what the player looks at. Held on through a shot, the next
//                   draw begins once the bow is ready again.
// And of a bow and an archer's `bow`, for either half:
//   drawnTo(bow, now)  how far it is through its draws, 0 until it is drawn, 1 at the last
//   bent(bow, now)     how far the bow itself is bent, 0 to 1
import type { Row, W } from '#engine/engine.ts'
import type { Wire } from '#engine/browser.ts'
import { mod } from '#addons/scenemanager/scenemanager.addon.ts'
import { json } from '#plugins/loader/loader.sim.ts'
import * as math from '#plugins/math/math.sim.ts'

export const MOTIONS = ['equip', 'ready', 'draw', 'drawn', 'loose', 'disarm'] as const
export const KEYS = ['out', 'draw', 'loose', 'drop', 'away'] as const
export type State = 'away' | (typeof MOTIONS)[number]
export type Draw = { t: number; flight: string; damage: number }
export type Bow = {
  item: string
  grip: { at: number[]; turn: number[] }
  string: { relaxed: number[]; full: number[]; hand: { at: number[]; turn: number[] } }
  motions: Record<(typeof MOTIONS)[number], string>
  keys: Record<(typeof KEYS)[number], string>
  drops: string[]
  draws: Draw[]
  nock: number[]
  range: number
  arrow: { model: string; sink: number; stand: number; from: number }
  bend: { clip: string; seconds: number; from: number; over: number }
}
export type Archery = { bows: Record<string, Bow> }
export type Now = { name: string; state: State; t: number; held: boolean; shots: number }
export type Line = { from: number[]; dir: number[] }
// The archer's body, as the plugin that plays it hands it: `over` and `under`, the motions its upper half and the whole
// of it play, null for none; `pos`, its feet; `motions` and `keys`, every one it has; `press(key)`, whether it played.
export type Body = { over: string | null; under: string | null; pos: number[]; motions: string[]; keys: string[]; press(key: string): boolean }
// What flies an arrow: the `flights` it knows, and `fire`, one let go from `at` toward what `line` covers within `range`,
// the `n`th of the row `from`, doing `damage` to the body it meets.
export type Loose = { flights: string[]; fire(arrow: { flight: string; at: number[]; line: Line; range: number; from: number; n: number; damage: number }): void }

const number = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const above = (v: unknown) => number(v) && v > 0
const least = (v: unknown) => number(v) && v >= 0
const word = (v: unknown) => typeof v === 'string' && v !== ''
const place = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every(number)

// What every field of a bow is: a test of it and what it says it is, or the fields it holds.
type Rule = [(v: any) => boolean, string] | { [field: string]: Rule }
const METRES: Rule = [place, '[x, y, z] in metres'], DEGREES: Rule = [place, '[x, y, z] in degrees'], WORD: Rule = [word, 'a name'], SECONDS: Rule = [least, 'seconds, 0 or more']
const each = (names: readonly string[]): Rule => Object.fromEntries(names.map(n => [n, WORD]))
const BOW: Record<keyof Bow, Rule> = {
  item: WORD,
  grip: { at: METRES, turn: DEGREES },
  string: { relaxed: METRES, full: METRES, hand: { at: METRES, turn: DEGREES } },
  motions: each(MOTIONS),
  keys: each(KEYS),
  drops: [v => Array.isArray(v) && v.every(word), 'a list of motions'],
  draws: [
    v => Array.isArray(v) && v.length > 0 && v[0]?.t === 0 && v.every((d, i) => d && Object.keys(d).length === 3 && number(d.t) && (i === 0 || d.t > v[i - 1].t) && word(d.flight) && least(d.damage)),
    'a list of { t, flight, damage }, the first t 0 and each later than the one before',
  ],
  nock: METRES,
  range: [above, 'metres, above 0'],
  arrow: { model: WORD, sink: [least, 'metres, 0 or more'], stand: SECONDS, from: SECONDS },
  bend: { clip: WORD, seconds: [above, 'seconds, above 0'], from: SECONDS, over: [above, 'seconds, above 0'] },
}
function fields(v: any, rules: Record<string, Rule>, what: string, of: string) {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Error(`archer3d: ${what} is ${JSON.stringify(v)}, and it is { ${Object.keys(rules).join(', ')} }`)
  for (const k of Object.keys(v)) if (!(k in rules)) throw new Error(`archer3d: ${what} has ${k}, which is none of ${Object.keys(rules).join(', ')}`)
  for (const [k, rule] of Object.entries(rules)) {
    const name = `${of}${k}`
    if (!Array.isArray(rule)) fields(v[k], rule, `${what.split("'s ")[0]}'s ${name}`, `${name}.`)
    else if (!rule[0](v[k])) throw new Error(`archer3d: ${what.split("'s ")[0]}'s ${name} is ${JSON.stringify(v[k])}, and it is ${rule[1]}`)
  }
}

const checked = new WeakSet<object>()
export function archeryOf(from: W | Wire): Archery {
  const world = ('find' in from ? from.world : from.scene.world!) as Record<string, any>
  const own = world.archer3d
  if (!own) throw new Error('archer3d: the scene gives no world.archer3d')
  if (!checked.has(own)) {
    for (const k of Object.keys(own)) if (k !== 'sheet' && k !== 'mods') throw new Error(`archer3d: world.archer3d has ${k}, and its fields are sheet and mods`)
    checked.add(own)
  }
  const file: Archery = json(from, own.sheet)
  if (!checked.has(file)) {
    if (typeof file?.bows !== 'object' || file.bows === null) throw new Error(`archer3d: the archery file ${own.sheet} is not { bows }`)
    for (const [name, bow] of Object.entries(file.bows)) fields(bow, BOW, `the bow ${name}`, '')
    checked.add(file)
  }
  return file
}
export function bowOf(from: W | Wire, name: string): Bow {
  const bow = archeryOf(from).bows[name]
  if (!bow) throw new Error(`archer3d: a row's bow is ${name}, which the archery file has not: it has ${Object.keys(archeryOf(from).bows).join(', ')}`)
  return bow
}

function asked<F extends (...args: any[]) => any>(w: W, name: string): F {
  const f = mod<F>(w.world, 'archer3d', name)
  if (!f) throw new Error(`archer3d: the scene names no world.archer3d.mods.${name}`)
  return f
}
const bodyOf = (w: W, me: Row) => asked<(w: W, me: Row) => Body>(w, 'body')(w, me)

// A bow's motions, keys and flights checked against the body that plays them and what flies them, once for each kind
// of archer.
const known = new WeakMap<Bow, Set<string>>()
function know(w: W, me: Row, name: string, bow: Bow, body: Body) {
  const kinds = known.get(bow) ?? new Set<string>()
  known.set(bow, kinds)
  if (kinds.has(me.kind)) return
  const all = (list: string[], has: string[], field: string, whose: string) => {
    for (const v of list) if (!has.includes(v)) throw new Error(`archer3d: the bow ${name}'s ${field} names ${v}, which ${whose} has not`)
  }
  all(Object.values(bow.motions), body.motions, 'motions', `the body of the ${me.kind}`)
  all(bow.drops, body.motions, 'drops', `the body of the ${me.kind}`)
  all(Object.values(bow.keys), body.keys, 'keys', `the body of the ${me.kind}`)
  all(bow.draws.map(d => d.flight), asked<(w: W) => Loose>(w, 'loose')(w).flights, 'draws', 'what flies its arrows')
  kinds.add(me.kind)
}

const stateOf = (bow: Bow, over: string | null): State => MOTIONS.find(s => bow.motions[s] === over) ?? 'away'

// The archer's `bow`, every field it has not yet filled in.
function now(me: Row): Now {
  const b = me.data.bow
  if (typeof b?.name !== 'string') throw new Error(`archer3d: the ${me.kind} ${me.id} carries no bow { name }`)
  if (b.state === undefined) me.data.bow = { name: b.name, state: 'away', t: 0, held: b.held === true, shots: 0 }
  return me.data.bow
}

export function pull(me: Row, held: boolean) {
  me.data.bow = { ...now(me), held }
}

export function drop(me: Row, w: W) {
  const b = now(me), bow = bowOf(w, b.name), body = bodyOf(w, me)
  const state = stateOf(bow, body.over)
  if (state === 'draw' || state === 'drawn') body.press(bow.keys.drop)
  me.data.bow = { ...b, held: false }
}

export function stow(me: Row, w: W) {
  const b = now(me), bow = bowOf(w, b.name), body = bodyOf(w, me)
  know(w, me, b.name, bow, body)
  const state = stateOf(bow, body.over)
  if (state === 'away') body.press(bow.keys.out)
  else if (state === 'ready') body.press(bow.keys.away)
}

// One arrow let go: where it leaves from, `nock` turned the way the player looks, and by which draw.
function shoot(me: Row, w: W, bow: Bow, body: Body, drawn: number, n: number) {
  const line = asked<(w: W, me: Row) => Line>(w, 'eye')(w, me)
  const yaw = math.atan2(line.dir[0], line.dir[2]), s = math.sin(yaw), c = math.cos(yaw)
  const [right, up, ahead] = bow.nock
  const at = [body.pos[0] - c * right + s * ahead, body.pos[1] + up, body.pos[2] + s * right + c * ahead]
  const { flight, damage } = bow.draws.filter(d => d.t <= drawn).pop()!
  asked<(w: W) => Loose>(w, 'loose')(w).fire({ flight, at, line, range: bow.range, from: me.id, n, damage })
}

export function run(me: Row, w: W, dt: number) {
  const b = now(me), bow = bowOf(w, b.name), was = bodyOf(w, me)
  know(w, me, b.name, bow, was)
  const state = stateOf(bow, was.over)
  const t = state === b.state ? b.t + dt : 0
  const drawing = state === 'draw' || state === 'drawn', dropped = was.under !== null && bow.drops.includes(was.under)
  let shots = b.shots
  if (drawing && (dropped || (state === 'draw' && !b.held))) was.press(bow.keys.drop)
  else if (state === 'drawn' && !b.held && was.press(bow.keys.loose)) shoot(me, w, bow, was, t, ++shots)
  else if (state === 'ready' && b.held && !dropped) was.press(bow.keys.draw)
  const then = stateOf(bow, bodyOf(w, me).over)
  me.data.bow = { ...b, state: then, t: then === state ? t : 0, shots }
}

// A place of the kit's frame in the item's own, y up and the way it shoots along −z, as its glb is written.
export const inItem = (v: number[]) => [v[0], v[2], -v[1]]

const clamp = (v: number) => Math.min(1, Math.max(0, v))

export function drawnTo(bow: Bow, b: Now): number {
  if (b.state !== 'drawn') return 0
  const last = bow.draws[bow.draws.length - 1].t
  return last > 0 ? clamp(b.t / last) : 1
}

export function bent(bow: Bow, b: Now): number {
  return b.state === 'drawn' ? 1 : b.state === 'draw' ? clamp((b.t - bow.bend.from) / bow.bend.over) : 0
}
