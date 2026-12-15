// guns3d's sheet: every gun a game has, everyone who holds one, and the shapes their hands make, in one file. It is a
// `json` entry of the scene's loader catalogue, `<game>.guns.json`, named by `world.guns3d.sheet`; the server reads its
// guns, the page all of it, and the guns3d workshop (`yarn workshop guns3d <game>`) writes it. Nothing about a gun or
// how it is held is anywhere else: no anim prop, no ik3d kind, no bodies sheet.
//
// The sheet is `{ guns, holders, grips, mounted }`. `guns`, `holders` and `grips` are the guns a person holds in their
// hands; `mounted` is the guns that stand on a mount of anything else (a mech's arm, a turret's ring), the second path,
// which has no hands, no moves and no holder.
//
//   guns     `{ <gun>: gun }`, each a gun a holder's `gun.name` may name:
//     item     the item of item3d's that is drawn as the gun (`world.item3d.items`), its parts posed by its own clips
//     damage   the harm of one round, a number, or `{ <part>: number }` (hitscan3d's `hurt`)
//     carry    the move role the gun is held in as it comes to the hand (a carry, `loop` true)
//     rest     null for a gun held by the hand alone, or `{ point, on }` for one that rests on the body (a launcher
//              on the shoulder): its `point` laid on the holder's body point `on`, the gun slid there from where the
//              hand puts it, and the hand reaching its grip there
//     stance   the stance its holder's body stands, walks and runs in while it holds the gun: a stance of the body's
//              rig (anim's `stances`), which the game writes into the row's `rig` (a rifle's `stand`, a pistol's
//              `pistol`), so the body plays the clips made for that gun
//     words    `{ <stage>: { <word>: numbers } }`: what runs each stage of the machine (`guns3d.sim.ts`, the stages and
//              what each asks of a word). A stage the gun gives no word for is not run; `aim`, `trigger`, `action`,
//              `feed` and `flight` each need one.
//     look     `{ <word>: numbers }`: what the page draws of the gun each frame and each round (`guns3d.plugin.ts`)
//     points   `{ <name>: { at, bone?, turn? } }`: places on the gun, in the kit's frame (x the gun's right, y toward
//              the muzzle, z up, metres), on the gun's part whose bone's name ends with `/<bone>` when a part carries
//              it, so it rides that part; `turn` [x, y, z] degrees (XYZ, in the item's frame), the way a hand on it
//              is turned. `grip` is where the holder's `hand` holds the gun: the hand's frame on the gun, which places the
//              gun in that hand; a move's other hand goes to the others.
//     moves    `{ <role>: <move> }`: the moves the gun is handled with, each role a name the gun's words and the
//              game ask for (`ready`, `aim`, `shot`, `reload`, `inspect`), each move a `json` entry of the
//              catalogue (`guns3d.moves.ts`)
//
//   holders  `{ <kind>: holder }`, each a body that holds a gun, by the kind its `holder` mod draws it as (anim's:
//            its `as`, else its kind). A holder is a Mixamo body: its arms are `LeftArm`, `LeftForeArm`, `LeftHand`
//            and `RightArm`, `RightForeArm`, `RightHand`, its fingers `<Left|Right>Hand<Thumb|Index|Middle|Ring|
//            Pinky><1|2|3>`.
//     aim      the field of the holder's row, radians, positive up, that pitches its body's upper half: the field
//              its anim kind's `reads` names `aim` (a dotted path reads into the row's fields). The gun is pitched
//              by the same, so it stays where the holder aims
//     hand     the end of the name of the bone the gun is held in, by its `grip` point: the gun's frame is that
//              bone's, as the clip puts it, times the inverse of the `grip` frame on the gun, so the gun goes wherever
//              the clip's hand goes. A move's `gun` moves the gun from there, about its grip, and the hand reaches the
//              grip where it went
//     sight    `{ pivot, at }`: where the holder's eye is while it looks down the sights. `pivot` [x, y, z] metres in
//              the body's own frame (x its left, y up, z forward, from its feet), the point its aim pitches about;
//              `at` [x, y, z] metres from the pivot in the aim frame there (the body's axes pitched up by its `aim`).
//              Down the sights the gun's `sight` point stands there, the camera looks from it and the round leaves
//              from it, all the way the holder aims; the server works it out off the body's place and turn as the
//              `body` mod hands them, so the three never part
//     poles    `{ left, right }`: the way each elbow points, [x, y, z] in the body root's frame
//     points   `{ <name>: { bone, at, turn } }`: places on the body a move's hand goes to (a magazine pouch, the
//              chest, the face), each in the frame of the bone whose name ends with `bone`, scale taken off,
//              `at` metres and `turn` degrees (XYZ)
//
//   grips    `{ <shape>: { left, right } }`: the shapes a hand's fingers make (`open`, `grip`, `pinch`), each hand
//            `{ thumb, index, middle, ring, pinky }`, each finger three joints from the knuckle out, each [x, y, z]
//            degrees (XYZ) from the joint's rest, the bind pose the body was rigged in
//
//   mounted  `{ <gun>: mounted gun }`, each a gun on a mount, which a row carries at the field its rule names
//            (`guns3d.sim.ts`, The second path):
//     damage   as a held gun's
//     words    as a held gun's: `{ <stage>: { <word>: numbers } }`, `aim`, `trigger`, `action`, `feed` and `flight`
//              each needing one. Its feed's `take` hands back no move, since a gun on a mount plays none
//     look     as a held gun's, drawn on the model the plugin that draws the mount hands (`guns3d.plugin.ts`)
//
// `check(sheet)` throws a sentence naming the gun, the holder or the grip and the field, for a sheet that is none of
// this. `fits(sheet, gun, role, move)` throws, naming the move, for a move that names a point the gun has not, a grip
// the sheet has not, or a part no point of the gun names a bone for; `holds(sheet, kind, move, role)` the same for a
// body point the holder has not.
import { names, type Move } from './guns3d.moves.ts'

// A place or a way of the kit's frame (x the gun's right, y toward the muzzle, z up, as pro-ng builds) in the item's
// own frame (y up, the muzzle toward −z, as its glb is written), where the gun's points are put on its copy.
export const inItem = (v: number[]) => [v[0], v[2], -v[1]]

export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'] as const
export type Finger = (typeof FINGERS)[number]
export type Point = { at: number[]; bone?: string; turn?: number[] }
export type BodyPoint = { bone: string; at: number[]; turn: number[] }
export type Words = Record<string, any>
export type Gun = {
  item: string
  damage: number | Record<string, number>
  carry: string
  stance: string
  rest: { point: string; on: string } | null
  words: Record<string, Words>
  look: Words
  points: Record<string, Point>
  moves: Record<string, string>
}
export type Sight = { pivot: number[]; at: number[] }
export type Holder = { hand: string; aim: string; sight: Sight; poles: { left: number[]; right: number[] }; points: Record<string, BodyPoint> }
export type Shape = Record<'left' | 'right', Record<Finger, number[][]>>
export type Mounted = { damage: number | Record<string, number>; words: Record<string, Words>; look: Words }
export type Sheet = { guns: Record<string, Gun>; holders: Record<string, Holder>; grips: Record<string, Shape>; mounted: Record<string, Mounted> }
// A kit gun's file as pro-ng writes it beside the gun's kit kind (`<kind>.guns.json`), which the bake's items tool
// carries in the item's sidecar (`guns`): the words the gun itself brings to each stage, where each number came from,
// its points, and where its hands go in its own clips. A gun's entry is made from it once, by the guns3d workshop's
// Add gun; from then the sheet's entry is the gun, and the kit's file is read by nothing else.
export type Kit = {
  about?: string
  words: Record<string, Words>
  sources?: Record<string, string>
  points: Record<string, Point>
  hands: Record<string, Record<string, [number, string][]>>
}

export const STAGES = ['aim', 'target', 'sights', 'trigger', 'charge', 'action', 'feed', 'spread', 'flight', 'after'] as const
const GUN = ['item', 'damage', 'carry', 'stance', 'rest', 'words', 'look', 'points', 'moves']
const MOUNTED = ['damage', 'words', 'look']
const HOLDER = ['hand', 'aim', 'sight', 'poles', 'points']

const said = (v: unknown) => JSON.stringify(v)
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const triple = (v: unknown): v is number[] => Array.isArray(v) && v.length === 3 && v.every(finite)
const plain = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v)
const named = (v: unknown): v is string => typeof v === 'string' && v.length > 0
const only = (v: Record<string, unknown>, fields: string[], what: string) => {
  for (const k of Object.keys(v)) if (!fields.includes(k)) throw new Error(`${what} has ${k}, and it is { ${fields.join(', ')} }`)
  for (const k of fields) if (!(k in v)) throw new Error(`${what} gives no ${k}, and it is { ${fields.join(', ')} }`)
}

function bodyPoint(p: unknown, what: string) {
  if (!plain(p)) throw new Error(`${what} is ${said(p)}, and it is { bone, at, turn }`)
  only(p, ['bone', 'at', 'turn'], what)
  if (!named(p.bone)) throw new Error(`${what} is on the bone ${said(p.bone)}, and it is the end of a bone's name`)
  if (!triple(p.at)) throw new Error(`${what} is at ${said(p.at)}, and it is [x, y, z] metres`)
  if (!triple(p.turn)) throw new Error(`${what} is turned ${said(p.turn)}, and it is [x, y, z] degrees`)
}

// A gun's damage, words and look, a held gun's and a mounted one's alike.
function machine(g: Record<string, any>, at: string) {
  const d = g.damage
  if (!(finite(d) || (plain(d) && Object.values(d).every(finite)))) throw new Error(`${at} does ${said(d)} damage, and it is a number or a number by part`)
  if (!plain(g.words)) throw new Error(`${at} has words of ${said(g.words)}, and they are { <stage>: { <word>: numbers } }`)
  for (const [stage, words] of Object.entries(g.words)) {
    if (!(STAGES as readonly string[]).includes(stage)) throw new Error(`${at}'s words have the stage ${stage}, and the stages are ${STAGES.join(', ')}`)
    if (!plain(words)) throw new Error(`${at}'s ${stage} is ${said(words)}, and it is { <word>: numbers }`)
  }
  if (!plain(g.look)) throw new Error(`${at} has a look of ${said(g.look)}, and it is { <word>: numbers }`)
}

export function check(sheet: unknown): asserts sheet is Sheet {
  if (!plain(sheet)) throw new Error(`guns3d's sheet is ${said(sheet)}, and it is { guns, holders, grips, mounted }`)
  only(sheet, ['guns', 'holders', 'grips', 'mounted'], "guns3d's sheet")
  if (!plain(sheet.guns)) throw new Error(`guns3d's sheet has guns of ${said(sheet.guns)}, and they are { <gun>: gun }`)
  for (const [name, g] of Object.entries(sheet.guns)) {
    const at = `guns3d's gun ${name}`
    if (!plain(g)) throw new Error(`${at} is ${said(g)}, and a gun is { ${GUN.join(', ')} }`)
    only(g, GUN, at)
    if (!named(g.item)) throw new Error(`${at} is the item ${said(g.item)}, and it is an item of item3d's`)
    machine(g, at)
    if (!plain(g.points)) throw new Error(`${at} has points of ${said(g.points)}, and they are { <name>: { at, bone?, turn? } }`)
    if (!('grip' in g.points)) throw new Error(`${at} has no grip point, where the holder's hand holds it`)
    for (const [p, v] of Object.entries(g.points)) {
      const where = `${at}'s point ${p}`
      if (!plain(v)) throw new Error(`${where} is ${said(v)}, and a point is { at, bone?, turn? }`)
      for (const k of Object.keys(v)) if (!['at', 'bone', 'turn'].includes(k)) throw new Error(`${where} has ${k}, and a point is { at, bone?, turn? }`)
      if (!triple(v.at)) throw new Error(`${where} is at ${said(v.at)}, and it is [x, y, z] metres in the kit's frame`)
      if (v.bone !== undefined && !named(v.bone)) throw new Error(`${where} is on the bone ${said(v.bone)}, and it is the end of a part's bone's name`)
      if (v.turn !== undefined && !triple(v.turn)) throw new Error(`${where} is turned ${said(v.turn)}, and it is [x, y, z] degrees`)
    }
    if (!plain(g.moves)) throw new Error(`${at} has moves of ${said(g.moves)}, and they are { <role>: <move entry> }`)
    for (const [role, entry] of Object.entries(g.moves)) if (!named(entry)) throw new Error(`${at}'s move ${role} is ${said(entry)}, and it is a json entry of the loader's catalogue`)
    if (g.rest !== null) {
      if (!plain(g.rest)) throw new Error(`${at} rests ${said(g.rest)}, and it is null or { point, on }`)
      only(g.rest, ['point', 'on'], `${at}'s rest`)
      if (!named(g.rest.point) || !(g.rest.point in g.points)) throw new Error(`${at} rests on its point ${said(g.rest.point)}, and it is one of its points: ${Object.keys(g.points).join(', ')}`)
      if (!named(g.rest.on)) throw new Error(`${at} rests on the body point ${said(g.rest.on)}, and it is the name of a point of its holders`)
    }
    if (!named(g.stance)) throw new Error(`${at} is held in the stance ${said(g.stance)}, and it is the name of a stance of its holder's rig`)
    if (!named(g.carry) || !(g.carry in g.moves)) throw new Error(`${at} is carried ${said(g.carry)} as it comes to the hand, and it is one of its moves: ${Object.keys(g.moves).join(', ')}`)
  }
  if (!plain(sheet.holders)) throw new Error(`guns3d's sheet has holders of ${said(sheet.holders)}, and they are { <kind>: holder }`)
  for (const [kind, h] of Object.entries(sheet.holders)) {
    const at = `guns3d's holder ${kind}`
    if (!plain(h)) throw new Error(`${at} is ${said(h)}, and a holder is { ${HOLDER.join(', ')} }`)
    only(h, HOLDER, at)
    if (!named(h.hand)) throw new Error(`${at} holds the gun in the bone ${said(h.hand)}, and it is the end of a bone's name`)
    if (!named(h.aim)) throw new Error(`${at} has the aim ${said(h.aim)}, and it is the name of the row's field that pitches the body, radians up`)
    if (!plain(h.sight)) throw new Error(`${at} has a sight of ${said(h.sight)}, and it is { pivot, at }`)
    only(h.sight, ['pivot', 'at'], `${at}'s sight`)
    if (!triple(h.sight.pivot)) throw new Error(`${at}'s sight pivots at ${said(h.sight.pivot)}, and it is [x, y, z] metres in the body's frame`)
    if (!triple(h.sight.at)) throw new Error(`${at}'s sight is at ${said(h.sight.at)}, and it is [x, y, z] metres from the pivot in the aim frame`)
    if (!plain(h.poles)) throw new Error(`${at} has poles of ${said(h.poles)}, and they are { left, right }`)
    only(h.poles, ['left', 'right'], `${at}'s poles`)
    for (const side of ['left', 'right'] as const) {
      const p = h.poles[side]
      if (!triple(p) || Math.hypot(...p) === 0) throw new Error(`${at}'s ${side} pole is ${said(p)}, and it is a direction [x, y, z]`)
    }
    if (!plain(h.points)) throw new Error(`${at} has points of ${said(h.points)}, and they are { <name>: { bone, at, turn } }`)
    for (const [p, v] of Object.entries(h.points)) bodyPoint(v, `${at}'s point ${p}`)
  }
  for (const [name, g] of Object.entries(sheet.guns)) if (g.rest) for (const [kind, h] of Object.entries(sheet.holders))
    if (!(g.rest.on in h.points)) throw new Error(`guns3d's gun ${name} rests on ${g.rest.on}, which the holder ${kind} has no point of: ${Object.keys(h.points).join(', ')}`)
  if (!plain(sheet.grips)) throw new Error(`guns3d's sheet has grips of ${said(sheet.grips)}, and they are { <shape>: { left, right } }`)
  for (const [shape, s] of Object.entries(sheet.grips)) {
    const at = `guns3d's grip ${shape}`
    if (!plain(s)) throw new Error(`${at} is ${said(s)}, and a grip is { left, right }`)
    only(s, ['left', 'right'], at)
    for (const side of ['left', 'right'] as const) {
      const hand = s[side]
      if (!plain(hand)) throw new Error(`${at}'s ${side} is ${said(hand)}, and it is { ${FINGERS.join(', ')} }`)
      only(hand, [...FINGERS], `${at}'s ${side}`)
      for (const f of FINGERS) {
        const joints = hand[f]
        if (!Array.isArray(joints) || joints.length !== 3 || !joints.every(triple)) throw new Error(`${at}'s ${side} ${f} is ${said(joints)}, and it is three joints, each [x, y, z] degrees`)
      }
    }
  }
  if (!plain(sheet.mounted)) throw new Error(`guns3d's sheet has mounted guns of ${said(sheet.mounted)}, and they are { <gun>: mounted gun }`)
  for (const [name, g] of Object.entries(sheet.mounted)) {
    const at = `guns3d's mounted gun ${name}`
    if (!plain(g)) throw new Error(`${at} is ${said(g)}, and a mounted gun is { ${MOUNTED.join(', ')} }`)
    only(g, MOUNTED, at)
    machine(g, at)
  }
}

// A move of a gun checked against the gun and the sheet: every gun point it names the gun has, every grip the sheet
// has, every part it moves carried by a point on a bone.
export function fits(sheet: Sheet, gun: string, role: string, move: Move) {
  const g = sheet.guns[gun]
  const at = `guns3d: the gun ${gun}'s move ${role} (${g.moves[role]})`
  const n = names(move)
  for (const p of n.gun) if (!(p in g.points)) throw new Error(`${at} names the point ${p}, which the gun has not: its points are ${Object.keys(g.points).join(', ')}`)
  for (const s of n.grips) if (!(s in sheet.grips)) throw new Error(`${at} makes the grip ${s}, which the sheet has not: its grips are ${Object.keys(sheet.grips).join(', ') || 'none'}`)
  for (const k of move.parts ?? []) if (g.points[k[2]].bone === undefined) throw new Error(`${at} moves the part ${k[2]}, a point on no part of the gun: give it the bone of the part it is on`)
  for (const k of move.throws ?? []) if (!(k[2] in g.points)) throw new Error(`${at} throws from ${k[2]}, which the gun has not`)
}

// A move checked against a holder: every body point it names the holder has.
export function holds(sheet: Sheet, kind: string, move: Move, role: string) {
  const h = sheet.holders[kind]
  for (const p of names(move).body) if (!(p in h.points)) throw new Error(`guns3d: the move ${role} puts a hand on ${p}, which the holder ${kind} has not: its points are ${Object.keys(h.points).join(', ') || 'none'}`)
}
