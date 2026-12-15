// The browser half of guns3d: every holder's gun drawn in its hands, handled by its moves. Its numbers are the sheet
// (`guns3d.sheet.ts`) and the moves it names (`guns3d.moves.ts`); the row's `gun` (`guns3d.sim.ts`) says which carry,
// which act and which rounds are playing and how far in. Nothing else says where the gun or the hands are.
//
// The holder. Each frame, for every row that holds an armed gun, the body the plugin that draws it hands through the
// `holder` mod, `world.guns3d.mods: { holder: '<a>' }`: `holder(plugins, row)`, `{ kind, root, limp }`, the kind the
// sheet's `holders` knows it by, its model root and whether it lies limp, or undefined while it has no model
// (anim's, `anim.guns3d.ts`). That plugin is listed before guns3d (`ahead`). A holder kind the sheet has not throws.
//
// The gun. guns3d makes its own copy of the gun's item (item3d's `mesh`) once item3d has made it, adds it to
// render3d's scene, and puts the gun's points on it as empties named as each point, on the part whose bone carries
// it. Each frame:
//   1. Every bone guns3d turned the frame before that still stands as it left it is put back (the body's and the
//      fingers'; the plugin that poses the body writes a bone only when its clip moved it), and every part of the gun
//      a move moved is put back at its rest.
//   2. The moves at this moment: the carry, faded in from the carry before it over its `fade` in from `carryT`; over
//      it the act playing at `moveT`, by its `weight`; over those, each round on the ledger playing its shot move at
//      the round's age, added. A channel a move leaves out is what is under it.
//   3. The body's bones turned by the moves' `body`, in each bone's own frame, after the clip has posed them.
//   4. The gun posed: the clips its trigger and feed show (`shown`), then the carry's clip, the act's and each
//      shot's, each at its time, through item3d's `pose`.
//   5. The gun placed in the holder's `hand` by its `grip` point: the gun's frame is the hand bone's, as the clip and
//      step 3 put it, times the inverse of the grip's frame on the gun, then moved by the moves' `gun` in the gun's own
//      frame about the grip. The gun goes wherever the clip's hand goes, and the clip aims it; a carry only turns or
//      moves it from there. A gun that rests on the body (its `rest`, a launcher on the shoulder) is then slid, not
//      turned, until its rest point is on the holder's body point, so the body carries it wherever the hand is. A gun
//      whose `sights` stage has a word keeps the holder's sight (`guns3d.sheet.ts`) for the camera to look from, and
//      goes, by the row's `sighted`, from there to where its sights word's `point` stands at that sight, turned by the
//      aim frame there, so down the sights the camera looks through the gun's sights; the hand reaches the grip there.
//   6. Each hand's target placed: the holder's `hand` on the gun's grip where step 5 put it (where the clip has the
//      hand, when no move moves the gun), the other where the moves put it: on a point of the gun or of the body, between two
//      places as the move goes from one to the other. ik3d bends the arms to them (`guns3d.ik3d.ts`, the `limbs`
//      mod), in its own tick and afterTick, after this plugin's.
//   7. Each part a move holds placed in its hand, its point in the palm; each part a move let go hidden.
//   8. The fingers made in the moves' grips, each joint turned from its bind pose.
// A limp holder's gun stays in its hand, and its other hand and fingers are let go to whatever made it limp.
// A gun whose item item3d has not made yet is waited for and draws nothing.
//
// The drops and throws. Each frame, every drop and throw of a move playing whose moment the playhead passed since
// the frame before throws its effect through particle3d (`emit`), at its point on the gun as the gun is drawn and
// along its way turned from the kit's frame into the world: the act's, and each round's shot move. A carry has none
// (`guns3d.moves.ts`). An effect the effects file has not throws, naming the move; until particle3d has read its
// file they wait.
//
// The look. A gun's `look` is words, each delivered as the server's are (`world.guns3d.mods.behaviors`), each a
// behavior with any of:
//   frame(l)     in this plugin's afterTick, every frame, once the gun stands where it is drawn
//   shot(l, f)   in its afterTick, once for each round of the holder's `fired` ledger this page has not drawn, `f`
//                the round: a muzzle's flash, a tracer, an impact
//   gone(l)      the frame the gun stops being drawn (its holder gone, the gun put down or taken off its mount), so
//                what the word keeps drawing is stopped
// `l` is the gun as drawn this frame: `plugins`, the holder's `row`, `at`, the path of the gun on the row (`gun` for
// a held gun), its `gun`, the gun's `entry` and `name`, the word's `numbers`, the drawn `object`, `point(name)`, the
// empty of that name on it, and `THREE`. A look word nothing delivered, or whose behavior has none of them, throws,
// naming it.
//
// The second path. Each frame, in this plugin's tick, every gun on a mount (`guns3d.sim.ts`, The second path) is
// drawn by its look alone: the model of the mount is the plugin's that draws it, which the `mount` mod hands,
// `world.guns3d.mods: { mount: '<a>' }`: `mount(plugins, row)`, `[{ at, object }]`, each mounted gun of the row, the
// path of it on the row and the model drawn for it, whose empties are its points (`point(name)`, the object of that
// name in it), as that plugin placed it the frame before, since this runs in the tick. A gun whose fields at `at` are
// not armed yet (no `mode`) is not drawn. A sheet with mounted guns in a scene that names no `mount` throws, as does
// one with held guns in a scene that names no `holder`.
//
// What it hands out: `limbs(id)`, the arms to bend for the holder `id` this frame, `[{ bones, pole, target }]`, the
// hands with a place this frame (none while it is limp or its gun not made); `object(id)`, the gun drawn for it;
// `sight(id, plugins)`, for a gun with sights, `{ frame, sighted, fov }`: the
// holder's sight this frame (the aim frame at it), how far down the sights it is, and the sights word's `fov`, which
// chasecamera3d looks through (`guns3d.chasecamera3d.ts`). The sights word
// looked down hands `down`, `{ point, fov }`, and the holder's gun carries `sighted`; `scope(id, plugins)`, for a gun
// whose sights word switches a view (it hands `view`, `{ fov, k }`), that field of view and how far it is on.
//
// The order. Listed after the holder's plugin, after item3d (whose copies it makes and poses), before ik3d (which
// reaches for the hands it places), before particle3d (which it emits through) and before render3d (which draws in
// its afterTick). The other orders throw. `close` takes every gun away.
import type * as THREE from 'three'
import type { Plugins } from '#engine/browser.ts'
import type { Row } from '#engine/engine.ts'
import { ahead, listed, mod, provided } from '#addons/scenemanager/scenemanager.addon.ts'
import { at as moveAt, passed, posed, weight, HANDS, type Hand, type Move, type Place, type Posed, type Quat } from './guns3d.moves.ts'
import { holds, inItem, FINGERS, type Gun, type Holder as HolderEntry, type Mounted, type Sheet } from './guns3d.sheet.ts'
import { behaviorsOf, forget, gunOf, mountedOf, moveOf, numbersOf, sheetOf, type Fired } from './guns3d.sim.ts'

type Three = typeof import('three')
export type Drawn = {
  plugins: Plugins
  row: Row
  at: string
  gun: Record<string, any>
  entry: Gun | Mounted
  name: string
  numbers: any
  object: THREE.Object3D
  point: (name: string) => THREE.Object3D
  THREE: Three
}
export type Look = { frame?(l: Drawn): void; shot?(l: Drawn, f: Fired): void; gone?(l: Drawn): void }
export type HolderMod = (plugins: Plugins, row: Row) => { kind: string; root: THREE.Object3D; limp: boolean } | undefined
export type MountMod = (plugins: Plugins, row: Row) => { at: string; object: THREE.Object3D }[]

// A gun's fields on the row at the dotted path `at`.
function stateAt(row: Row, at: string): Record<string, any> | undefined {
  let v: any = row.data
  for (const f of at.split('.')) v = v?.[f]
  return v
}
export type Limb = { bones: [string, string, string]; pole: number[]; target: THREE.Object3D }

// A Mixamo body's arms and fingers, by the end of each bone's name.
const ARMS: Record<Hand, [string, string, string]> = { left: ['LeftArm', 'LeftForeArm', 'LeftHand'], right: ['RightArm', 'RightForeArm', 'RightHand'] }
const fingerBone = (hand: Hand, finger: string, joint: number) => `${hand === 'left' ? 'Left' : 'Right'}Hand${finger[0].toUpperCase()}${finger.slice(1)}${joint + 1}`
const DEG = Math.PI / 180

// A bone's name with the `_N` three's loaders give a repeated name taken off.
const base = (s: string) => s.replace(/_\d+$/, '')

// The holder's aim frame at `at`: the body's own turn (its model root's, `root`) pitched up by `pitch` radians the way
// anim pitches its upper half, about the body's right, so a body that faces +z and aims level has x its left, y up and
// z forward. It is what the clip cannot move, so what is placed in it stays on the aim.
export function aimFrame(T: typeof import('three'), root: THREE.Quaternion, at: THREE.Vector3, pitch: number): THREE.Matrix4 {
  const q = root.clone().multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -pitch))
  return new T.Matrix4().compose(at, q, new T.Vector3(1, 1, 1))
}

// The holder's aim, radians up: the row's field its sheet entry names, a dotted path reading into the row's fields.
function aimOf(row: Row, kind: string, holder: HolderEntry): number {
  let v: any = row.data
  for (const f of holder.aim.split('.')) v = v?.[f]
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`guns3d: the ${row.kind} ${row.id}'s ${holder.aim} is ${JSON.stringify(v)}, and the holder ${kind}'s aim is the row's field that pitches its body, radians up`)
  return v
}

type Turned = { bone: THREE.Object3D; before: THREE.Quaternion; after: THREE.Quaternion }
type Part = { bone: THREE.Object3D; position: THREE.Vector3; quaternion: THREE.Quaternion; scale: THREE.Vector3 }
// A holder drawn: its gun's copy and what is known of it, its hands' targets, what was turned and moved last frame,
// and where the playheads were for the drops and throws.
type Held = {
  name: string
  item: string
  kind: string
  root: THREE.Object3D
  object: THREE.Object3D
  points: Map<string, THREE.Object3D>
  parts: Map<string, Part>
  targets: Record<Hand, THREE.Object3D>
  reaching: Hand[]
  poles: Record<Hand, number[]>
  limp: boolean
  turned: Turned[]
  touched: Set<string>
  bones: Map<string, { main: THREE.Object3D; copies: THREE.Object3D[] }>
  rests: Map<THREE.Object3D, THREE.Quaternion>
  // the holder's sight this frame, while the gun has sights
  sight: THREE.Matrix4
  act: { move: string; t: number } | undefined
  rounds: Map<number, number>
  drawn: number
  // the gun as its look words were last handed it, for their `gone`
  last: Drawn | undefined
}

// A gun on a mount drawn (The second path): its model, the last round its look drew, and the gun as its look words
// were last handed it.
type Mount = { object: THREE.Object3D; name: string; drawn: number; last: Drawn | undefined }

export function guns3d() {
  let started = false
  let table: Record<string, unknown> | undefined
  let T: Three | undefined
  const held = new Map<number, Held>()
  // every gun on a mount drawn, by its row's id and its path
  const onMounts = new Map<string, Mount>()
  // the sheet and the moves asked of the loader, each told to the server half's checks when written again
  const watched = new Set<string>()

  // The bone of a holder whose name, `_N` aside, ends with `suffix` and has no `_N` (else the first), and every other
  // copy's bone of that name.
  function boneOf(h: Held, suffix: string) {
    let b = h.bones.get(suffix)
    if (b) return b
    const all: THREE.Object3D[] = []
    h.root.traverse(o => { if ((o as THREE.Bone).isBone && base(o.name).endsWith(suffix)) all.push(o) })
    if (!all.length) throw new Error(`guns3d: the holder ${h.kind} has no bone ending ${suffix}`)
    const main = all.find(o => o.name === base(o.name)) ?? all[0]
    b = { main, copies: all.filter(o => o !== main && base(o.name) === base(main.name)) }
    h.bones.set(suffix, b)
    return b
  }

  // A bone's rotation in its parent as the body was rigged, from its skeleton's bind matrices.
  function restOf(h: Held, bone: THREE.Object3D): THREE.Quaternion {
    let q = h.rests.get(bone)
    if (q) return q
    let skeleton: THREE.Skeleton | undefined
    h.root.traverse(o => { if (!skeleton && (o as THREE.SkinnedMesh).isSkinnedMesh && (o as THREE.SkinnedMesh).skeleton.bones.includes(bone as THREE.Bone)) skeleton = (o as THREE.SkinnedMesh).skeleton })
    if (!skeleton) throw new Error(`guns3d: the holder ${h.kind}'s bone ${bone.name} binds no skin, so its fingers have no bind pose`)
    const i = skeleton.bones.indexOf(bone as THREE.Bone)
    const world = skeleton.boneInverses[i].clone().invert()
    const j = skeleton.bones.indexOf(bone.parent as THREE.Bone)
    const parent = j >= 0 ? skeleton.boneInverses[j].clone() : new T!.Matrix4()
    const local = parent.multiply(world)
    q = new T!.Quaternion()
    local.decompose(new T!.Vector3(), q, new T!.Vector3())
    h.rests.set(bone, q)
    return q
  }

  // A bone set to a local rotation, and every copy of it, kept so it is put back next frame.
  function turn(h: Held, suffix: string, q: THREE.Quaternion) {
    const b = boneOf(h, suffix)
    for (const o of [b.main, ...b.copies]) {
      const before = o.quaternion.clone()
      o.quaternion.copy(q)
      h.turned.push({ bone: o, before, after: o.quaternion.clone() })
    }
  }

  // Every bone turned last frame that still stands as it was left, put back as it stood before.
  function putBack(h: Held) {
    for (let i = h.turned.length - 1; i >= 0; i--) {
      const t = h.turned[i]
      if (t.bone.quaternion.equals(t.after)) t.bone.quaternion.copy(t.before)
    }
    h.turned = []
  }

  // A bone's world place and rotation, its scale taken off.
  function frameOf(o: THREE.Object3D) {
    const at = new T!.Vector3(), q = new T!.Quaternion()
    o.matrixWorld.decompose(at, q, new T!.Vector3())
    return { at, q }
  }

  const toQuat = (q: Quat) => new T!.Quaternion(q[0], q[1], q[2], q[3])
  const degrees = (v: number[]) => new T!.Quaternion().setFromEuler(new T!.Euler(v[0] * DEG, v[1] * DEG, v[2] * DEG, 'XYZ'))

  // A new copy of the gun with its points on it as empties, each on the bone that carries it or on the copy.
  function make(plugins: Plugins, row: Row, name: string, entry: Gun, kind: string, root: THREE.Object3D): Held {
    const object = plugins.item3d.mesh(entry.item) as THREE.Object3D
    object.name = `guns3d ${name} ${row.id}`
    object.updateMatrixWorld(true)
    const bones = (object as THREE.SkinnedMesh).skeleton?.bones ?? []
    const points = new Map<string, THREE.Object3D>()
    const parts = new Map<string, Part>()
    for (const [p, v] of Object.entries(entry.points)) {
      const empty = new T!.Object3D()
      empty.name = p
      const rest = new T!.Matrix4().compose(new T!.Vector3().fromArray(inItem(v.at)), degrees(v.turn ?? [0, 0, 0]), new T!.Vector3(1, 1, 1))
      let on: THREE.Object3D = object
      if (v.bone !== undefined) {
        const bone = bones.find(b => b.name.endsWith(`/${v.bone}`) || b.name === v.bone)
        if (!bone) throw new Error(`guns3d: the gun ${name}'s point ${p} is on the part ${v.bone}, which the item ${entry.item} has not`)
        on = bone
        parts.set(p, { bone, position: bone.position.clone(), quaternion: bone.quaternion.clone(), scale: bone.scale.clone() })
      }
      new T!.Matrix4().copy(on.matrixWorld).invert().multiply(object.matrixWorld).multiply(rest).decompose(empty.position, empty.quaternion, empty.scale)
      on.add(empty)
      points.set(p, empty)
    }
    plugins.render3d.scene.add(object)
    const target = (hand: Hand) => {
      const o = new T!.Object3D()
      o.name = `guns3d ${hand} hand ${row.id}`
      plugins.render3d.scene.add(o)
      return o
    }
    return {
      name, item: entry.item, kind, root, object, points, parts, targets: { left: target('left'), right: target('right') }, reaching: [], poles: { left: [0, 0, 0], right: [0, 0, 0] }, limp: false,
      turned: [], touched: new Set(), bones: new Map(), rests: new Map(), sight: new T!.Matrix4(), act: undefined, rounds: new Map(), drawn: row.data.gun.shots,
      last: undefined,
    }
  }

  // Every look word of the gun last drawn as `last` told it is gone.
  function gone(last: Drawn | undefined) {
    if (!last) return
    for (const { behavior, numbers } of looks(last.entry, last.name)) behavior.gone?.({ ...last, numbers })
  }

  function drop(id: number) {
    const h = held.get(id)
    if (!h) return
    gone(h.last)
    putBack(h)
    h.object.removeFromParent()
    for (const hand of HANDS) h.targets[hand].removeFromParent()
    held.delete(id)
  }

  const pointOf = (h: Held, p: string) => {
    const o = h.points.get(p)
    if (!o) throw new Error(`guns3d: the gun ${h.name} has no point ${p}`)
    return o
  }

  // A place as a world frame this frame: a point of the gun, or of the holder's body.
  function placed(h: Held, holder: HolderEntry, p: Place) {
    if ('gun' in p) return frameOf(pointOf(h, p.gun))
    const b = holder.points[p.body]
    if (!b) throw new Error(`guns3d: a move puts a hand on ${p.body}, which the holder ${h.kind} has not`)
    const f = frameOf(boneOf(h, b.bone).main)
    return { at: new T!.Vector3().fromArray(b.at).applyQuaternion(f.q).add(f.at), q: f.q.clone().multiply(degrees(b.turn)) }
  }

  type Frame = { at: THREE.Vector3; q: THREE.Quaternion }
  const mix = (a: Frame, b: Frame, s: number): Frame => ({ at: a.at.clone().lerp(b.at, s), q: a.q.clone().slerp(b.q, s) })
  // A hand's frame in one move's pose, between its two places.
  const handIn = (h: Held, holder: HolderEntry, p: Posed, hand: Hand): Frame | undefined => {
    const b = p.hands[hand]
    if (!b) return undefined
    return mix(placed(h, holder, b.from), placed(h, holder, b.to), b.s)
  }
  // Two layers of one channel: the upper over the lower by `s`; either may be missing.
  function over<V>(lower: V | undefined, upper: V | undefined, s: number, blend: (a: V, b: V, s: number) => V): V | undefined {
    if (upper === undefined || s <= 0) return lower
    if (lower === undefined) return upper
    return blend(lower, upper, s)
  }
  // A grip's joints as rotations, between two shapes.
  const gripIn = (sheet: Sheet, p: Posed, hand: Hand): THREE.Quaternion[][] | undefined => {
    const g = p.grips[hand]
    if (!g) return undefined
    const shape = (s: string) => {
      const found = sheet.grips[s]
      if (!found) throw new Error(`guns3d: a move makes the grip ${s}, which the sheet has not`)
      return FINGERS.map(f => found[hand][f].map(degrees))
    }
    const a = shape(g.from), b = shape(g.to)
    return a.map((joints, i) => joints.map((q, j) => q.clone().slerp(b[i][j], g.s)))
  }
  const gripsOver = (a: THREE.Quaternion[][], b: THREE.Quaternion[][], s: number) => a.map((joints, i) => joints.map((q, j) => q.clone().slerp(b[i][j], s)))
  const gunOver = (a: Frame, b: Frame, s: number) => mix(a, b, s)
  const gunIn = (p: Posed): Frame | undefined => (p.gun ? { at: new T!.Vector3().fromArray(p.gun.at), q: toQuat(p.gun.turn) } : undefined)
  const bodyOver = (a: Record<string, THREE.Quaternion>, b: Record<string, THREE.Quaternion>, s: number) => {
    const out: Record<string, THREE.Quaternion> = {}
    for (const bone of new Set([...Object.keys(a), ...Object.keys(b)])) out[bone] = (a[bone] ?? new T!.Quaternion()).clone().slerp(b[bone] ?? new T!.Quaternion(), s)
    return out
  }
  const bodyIn = (p: Posed) => {
    if (!p.body) return undefined
    const out: Record<string, THREE.Quaternion> = {}
    for (const [bone, q] of Object.entries(p.body)) out[bone] = toQuat(q)
    return out
  }

  // The moves playing for a holder this moment: each with its pose, how much of it shows, and its own clock.
  function layers(plugins: Plugins, h: Held, row: Row, sheet: Sheet) {
    const g = row.data.gun
    const of = (role: string) => {
      const m = moveOf(plugins.wire, h.name, role)
      holds(sheet, h.kind, m, role)
      return m
    }
    const now = of(g.carry), was = of(g.carried)
    const carry = { now: posed(now, moveAt(now, g.carryT)), was: posed(was, moveAt(was, g.carryT)), k: weight(now, g.carryT) }
    let act: { move: Move; posed: Posed; w: number; t: number } | undefined
    if (g.move) {
      const m = of(g.move)
      act = { move: m, posed: posed(m, moveAt(m, g.moveT)), w: weight(m, g.moveT), t: g.moveT }
    }
    // a held gun's every round has its shot move
    const shots = (g.fired as Fired[]).flatMap(f => {
      const m = of(f.move!)
      return f.age <= m.length ? [{ round: f, move: m, posed: posed(m, f.age) }] : []
    })
    return { carry, act, shots }
  }

  // What the gun's sights words hand the page, each read off the row's gun through its behavior's `ask`: `down`,
  // `{ point, fov }`, the word the gun is looked down (`sight`), or `view`, `{ fov, k }`, a view that switches
  // (`scope`). Undefined for a gun none of whose sights words gives it; more than one throws.
  function sightsAsk<V>(plugins: Plugins, name: string, gun: Record<string, any>, ask: 'down' | 'view'): V | undefined {
    const entry = gunOf(plugins.wire, name)
    const found = Object.entries(entry.words.sights ?? {}).flatMap(([word, numbers]) => {
      const b = table![word] as Record<string, (r: unknown) => V> | undefined
      if (!b) throw new Error(`guns3d has no behavior for the gun ${name}'s sights word ${word}: no plugin world.guns3d.mods.behaviors names delivers it`)
      return b[ask] ? [b[ask]({ gun, entry, numbers, name })] : []
    })
    if (found.length > 1) throw new Error(`guns3d: the gun ${name} gives ${found.length} sights words with ${ask}, and a gun has one`)
    return found[0]
  }
  const sightsOf = (plugins: Plugins, name: string, gun: Record<string, any>) => sightsAsk<{ point: string; fov: number }>(plugins, name, gun, 'down')

  // The holder's sight this frame into `out`: its `pivot` in the body's own frame, `at` from there in the aim frame,
  // turned as the aim frame is (`guns3d.sheet.ts`, the holder's `sight`), as the server's `sight` works it out.
  function sightFrame(h: Held, holder: HolderEntry, row: Row, out: THREE.Matrix4) {
    h.root.updateWorldMatrix(true, false)
    const q = h.root.getWorldQuaternion(new T!.Quaternion())
    const pivot = new T!.Vector3().fromArray(holder.sight.pivot).applyQuaternion(q).add(h.root.getWorldPosition(new T!.Vector3()))
    const aimed = aimFrame(T!, q, pivot, aimOf(row, h.kind, holder))
    return out.copy(aimed).multiply(new T!.Matrix4().makeTranslation(holder.sight.at[0], holder.sight.at[1], holder.sight.at[2]))
  }

  // One holder drawn this frame (steps 1 to 8 of the header).
  function draw(plugins: Plugins, h: Held, row: Row, sheet: Sheet, holder: HolderEntry) {
    const g = row.data.gun
    putBack(h)
    for (const p of h.touched) {
      const part = h.parts.get(p)!
      part.bone.position.copy(part.position)
      part.bone.quaternion.copy(part.quaternion)
      part.bone.scale.copy(part.scale)
    }
    h.touched.clear()
    const L = layers(plugins, h, row, sheet)
    const { carry, act, shots } = L
    const aw = act?.w ?? 0

    // 3: the body
    if (!h.limp) {
      let body = over(bodyIn(carry.was), bodyIn(carry.now), carry.k, bodyOver)
      body = over(body, act ? bodyIn(act.posed) : undefined, aw, bodyOver)
      for (const s of shots) {
        const add = bodyIn(s.posed)
        if (!add) continue
        body = body ?? {}
        for (const [bone, q] of Object.entries(add)) body[bone] = (body[bone] ?? new T!.Quaternion()).clone().multiply(q)
      }
      for (const [bone, q] of Object.entries(body ?? {})) turn(h, bone, boneOf(h, bone).main.quaternion.clone().multiply(q))
      h.root.updateMatrixWorld(true)
    }

    // 4: the gun posed by the clips it shows and the moves' clips
    const clips: { clip: string; t: number }[] = (g.shown as string[]).map(clip => ({ clip, t: Infinity }))
    for (const p of [carry.now.clip, act?.posed.clip, ...shots.map(s => s.posed.clip)]) if (p) clips.push(p)
    plugins.item3d.pose(h.object, clips)

    // 5: the gun placed in the holder's hand by its grip
    let gun = over(gunIn(carry.was), gunIn(carry.now), carry.k, gunOver)
    gun = over(gun, act ? gunIn(act.posed) : undefined, aw, gunOver)
    const offset = gun ?? { at: new T!.Vector3(), q: new T!.Quaternion() }
    for (const s of shots) {
      const add = gunIn(s.posed)
      if (!add) continue
      offset.at.add(add.at.clone().applyQuaternion(offset.q))
      offset.q.multiply(add.q)
    }
    // the gun's frame is the hand bone's, as the clip and the body's turns put it, times the inverse of its grip frame
    // on the gun, then moved by the moves' `gun` in the gun's own frame about its grip; the hand reaches the grip there
    h.object.updateMatrixWorld(true)
    const grip = h.object.matrixWorld.clone().invert().multiply(pointOf(h, 'grip').matrixWorld)
    // the hand as the clip put it, not as last frame's reach left it (ik3d solves after this, and would else take the
    // carry's turn again each frame)
    const bone = boneOf(h, holder.hand).main
    plugins.ik3d?.loosen?.(row.id)
    let top: THREE.Object3D = bone
    while (top.parent) top = top.parent
    top.updateMatrixWorld(true)
    const hand = frameOf(bone)
    const pivot = new T!.Vector3().setFromMatrixPosition(grip)
    const about = new T!.Matrix4().makeTranslation(pivot.x, pivot.y, pivot.z)
      .multiply(new T!.Matrix4().compose(offset.at, offset.q, new T!.Vector3(1, 1, 1)))
      .multiply(new T!.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z))
    const spot = new T!.Matrix4().compose(hand.at, hand.q, new T!.Vector3(1, 1, 1)).multiply(grip.clone().invert()).multiply(about)
    // a gun that rests on the body (its `rest`): slid, not turned, until its rest point is on the holder's point, and
    // the hand reaches the grip there
    const rest = sheet.guns[h.name].rest
    if (rest) {
      const from = frameOf(pointOf(h, rest.point)).at.applyMatrix4(h.object.matrixWorld.clone().invert()).applyMatrix4(spot)
      const to = placed(h, holder, { body: rest.on }).at
      spot.premultiply(new T!.Matrix4().makeTranslation(to.x - from.x, to.y - from.y, to.z - from.z))
    }
    // down the sights, the gun's sight point stands at the holder's sight, turned by the aim frame there, and the
    // gun goes from where the hand puts it to there by `sighted`
    const down = sightsOf(plugins, h.name, g)
    const k = down && !h.limp ? (g.sighted as number) : 0
    if (down) sightFrame(h, holder, row, h.sight)
    if (down && k > 0) {
      const half = new T!.Quaternion().setFromAxisAngle(new T!.Vector3(0, 1, 0), Math.PI)
      const by = h.object.matrixWorld.clone().invert().multiply(pointOf(h, down.point).matrixWorld)
      const there = h.sight.clone().multiply(new T!.Matrix4().compose(new T!.Vector3(), half, new T!.Vector3(1, 1, 1))).multiply(by.invert())
      const a = { at: new T!.Vector3(), q: new T!.Quaternion() }, b = { at: new T!.Vector3(), q: new T!.Quaternion() }, s = new T!.Vector3()
      spot.decompose(a.at, a.q, s)
      there.decompose(b.at, b.q, s)
      const f = mix(a, b, k)
      spot.compose(f.at, f.q, new T!.Vector3(1, 1, 1))
    }
    const gripped = spot.clone().multiply(grip)
    spot.decompose(h.object.position, h.object.quaternion, h.object.scale)
    h.object.updateMatrixWorld(true)

    // 6: the hands' targets
    h.reaching = []
    if (h.limp) return
    for (const hand of HANDS) {
      if (ARMS[hand][2] === holder.hand) {
        gripped.decompose(h.targets[hand].position, h.targets[hand].quaternion, new T!.Vector3())
        h.targets[hand].updateMatrixWorld(true)
        h.reaching.push(hand)
        continue
      }
      let f = over(handIn(h, holder, carry.was, hand), handIn(h, holder, carry.now, hand), carry.k, mix)
      f = over(f, act ? handIn(h, holder, act.posed, hand) : undefined, aw, mix)
      if (!f) continue
      h.targets[hand].position.copy(f.at)
      h.targets[hand].quaternion.copy(f.q)
      h.targets[hand].updateMatrixWorld(true)
      h.reaching.push(hand)
    }

    // 7: the parts a move holds or let go; the act's say, else the carry's
    const parts = { ...carry.now.parts, ...(act?.posed.parts ?? {}) }
    for (const [p, state] of Object.entries(parts)) {
      if (state === 'seated') continue
      const part = h.parts.get(p)!
      h.touched.add(p)
      if (state === 'gone') { part.bone.scale.setScalar(1e-4); part.bone.updateMatrixWorld(true); continue }
      if (!h.reaching.includes(state.held)) continue
      const empty = pointOf(h, p)
      const world = h.targets[state.held].matrixWorld.clone().multiply(empty.matrix.clone().invert())
      new T!.Matrix4().copy(part.bone.parent!.matrixWorld).invert().multiply(world).decompose(part.bone.position, part.bone.quaternion, part.bone.scale)
      part.bone.updateMatrixWorld(true)
    }

    // 8: the fingers
    for (const hand of HANDS) {
      let grip = over(gripIn(sheet, carry.was, hand), gripIn(sheet, carry.now, hand), carry.k, gripsOver)
      grip = over(grip, act ? gripIn(sheet, act.posed, hand) : undefined, aw, gripsOver)
      if (!grip) continue
      FINGERS.forEach((finger, i) => {
        for (let j = 0; j < 3; j++) {
          const suffix = fingerBone(hand, finger, j)
          turn(h, suffix, restOf(h, boneOf(h, suffix).main).clone().multiply(grip![i][j]))
        }
      })
    }
  }

  // The drops and throws the playheads passed since the frame before (The drops and throws, header).
  function throwAll(plugins: Plugins, h: Held, row: Row) {
    const g = row.data.gun
    const due: { move: string; from: number; to: number }[] = []
    if (g.move) {
      const from = h.act && h.act.move === g.move && h.act.t <= g.moveT ? h.act.t : -1
      due.push({ move: g.move, from, to: g.moveT })
      h.act = { move: g.move, t: g.moveT }
    } else h.act = undefined
    const seen = new Set<number>()
    for (const f of g.fired as Fired[]) {
      seen.add(f.id)
      due.push({ move: f.move!, from: h.rounds.get(f.id) ?? -1, to: f.age })
      h.rounds.set(f.id, f.age)
    }
    for (const id of [...h.rounds.keys()]) if (!seen.has(id)) h.rounds.delete(id)
    const p = plugins.particle3d
    for (const d of due) {
      const happened = passed(moveOf(plugins.wire, h.name, d.move), d.from, d.to)
      if (!happened.length) continue
      if (!p) throw new Error(`guns3d: the gun ${h.name}'s move ${d.move} throws effects through particle3d, which this scene does not list`)
      if (!p.ready()) continue
      for (const e of happened) {
        if (!p.has(e.effect)) throw new Error(`guns3d: the gun ${h.name}'s move ${d.move} throws ${e.effect}, which the effects file has not`)
        const at = frameOf(pointOf(h, e.point)).at
        const way = new T!.Vector3().fromArray(inItem(e.way)).transformDirection(h.object.matrixWorld)
        p.emit(e.effect, at.toArray(), { dir: way.toArray() })
      }
    }
  }

  // A gun's look words with their behaviors and numbers, from the table this client's mods delivered once.
  function looks(entry: Gun | Mounted, name: string) {
    return Object.entries(entry.look).map(([word, numbers]) => {
      const behavior = table![word] as Look | undefined
      if (!behavior) throw new Error(`guns3d has no behavior for the gun ${name}'s look word ${word}: no plugin world.guns3d.mods.behaviors names delivers it`)
      if (!behavior.frame && !behavior.shot && !behavior.gone) throw new Error(`guns3d: the gun ${name}'s look word ${word} has none of frame, shot and gone`)
      return { behavior, numbers }
    })
  }

  function begin(plugins: Plugins) {
    if (started) return
    const scene = plugins.wire.scene
    const order = listed(scene)
    const before = (a: string) => order.includes(a) && order.indexOf(a) < order.indexOf('guns3d')
    if (!plugins.render3d) throw new Error('guns3d draws through render3d, which this scene does not name')
    if (before('render3d')) throw new Error('guns3d is listed after render3d, which would draw its guns a frame late')
    table = behaviorsOf(scene.world!)
    T = plugins.render3d.THREE
    started = true
  }

  // The checks of the paths the sheet has guns of, once it has landed: held guns are drawn in the hands of the
  // `holder` mod's bodies, as item3d's items, before ik3d and particle3d; mounted ones on the `mount` mod's models.
  let checked = false
  function check(plugins: Plugins, sheet: Sheet) {
    if (checked) return
    const scene = plugins.wire.scene
    const order = listed(scene)
    const before = (a: string) => order.includes(a) && order.indexOf(a) < order.indexOf('guns3d')
    if (Object.keys(sheet.guns).length) {
      ahead(scene, 'guns3d', 'holder')
      if (!mod(scene.world!, 'guns3d', 'holder')) throw new Error('guns3d draws the gun each holder holds, and the scene names no world.guns3d.mods.holder')
      if (!plugins.item3d) throw new Error("guns3d draws its guns as item3d's items, and this scene does not name item3d")
      if (!before('item3d')) throw new Error('guns3d is listed before item3d, whose copies it makes and poses')
      if (before('ik3d')) throw new Error('guns3d is listed after ik3d, which reaches for the hands guns3d places in its tick')
      if (before('particle3d')) throw new Error('guns3d is listed after particle3d, which would draw its effects a frame late')
    }
    if (Object.keys(sheet.mounted).length) {
      provided(scene, 'guns3d', 'mount')
      if (!mod(scene.world!, 'guns3d', 'mount')) throw new Error('guns3d draws the look of each gun on a mount on the model the mount mod hands, and the scene names no world.guns3d.mods.mount')
    }
    checked = true
  }

  // Each mounted gun of every row drawn by its look (The second path), from its model as placed the frame before.
  function mounts(plugins: Plugins, world: Record<string, any>) {
    const mountOf = mod<MountMod>(world, 'guns3d', 'mount')
    if (!mountOf) return
    const here = new Set<string>()
    for (const row of plugins.wire.rows as Row[]) {
      for (const { at, object } of mountOf(plugins, row)) {
        const g = stateAt(row, at)
        if (!g || typeof g.name !== 'string' || g.mode === undefined) continue
        const key = `${row.id} ${at}`
        here.add(key)
        let m = onMounts.get(key)
        if (m && (m.name !== g.name || m.object !== object)) { gone(m.last); m = undefined }
        if (!m) onMounts.set(key, (m = { object, name: g.name, drawn: g.shots, last: undefined }))
        const entry = mountedOf(plugins.wire, g.name)
        const point = (p: string) => {
          const o = object.getObjectByName(p)
          if (!o) throw new Error(`guns3d: the model of the mounted gun ${g.name} at ${at} of the ${row.kind} ${row.id} has no point ${p}`)
          return o
        }
        const drawn = (numbers: any): Drawn => ({ plugins, row, at, gun: g, entry, name: g.name, numbers, object, point, THREE: T! })
        m.last = drawn(undefined)
        const words = looks(entry, g.name)
        for (const { behavior, numbers } of words) behavior.frame?.(drawn(numbers))
        for (const f of g.fired as Fired[]) {
          if (f.id <= m.drawn) continue
          for (const { behavior, numbers } of words) behavior.shot?.(drawn(numbers), f)
        }
        m.drawn = Math.max(m.drawn, g.shots)
      }
    }
    for (const [key, m] of [...onMounts]) if (!here.has(key)) { gone(m.last); onMounts.delete(key) }
  }

  // Each file the sheet names, its checks forgotten when it is written again.
  function watch(plugins: Plugins, name: string) {
    if (watched.has(name)) return
    watched.add(name)
    plugins.loader.onWritten(name, () => forget(plugins.loader.get(name)))
  }

  const me = {
    tick(plugins: Plugins) {
      begin(plugins)
      const world = plugins.wire.scene.world!
      const n = numbersOf(world)
      watch(plugins, n.sheet)
      if (!plugins.loader.ready(n.sheet)) return
      const sheet = sheetOf(plugins.wire)
      check(plugins, sheet)
      mounts(plugins, world)
      for (const g of Object.values(sheet.guns)) for (const file of Object.values(g.moves)) watch(plugins, file)
      const holderOf = mod<HolderMod>(world, 'guns3d', 'holder')
      const seen = new Set<number>()
      for (const row of plugins.wire.rows as Row[]) {
        if (!holderOf) break
        const g = row.data.gun
        if (!g || typeof g.name !== 'string' || g.mode === undefined) continue
        const body = holderOf(plugins, row)
        if (!body) continue
        const entry = gunOf(plugins.wire, g.name)
        const holder = sheet.holders[body.kind]
        if (!holder) throw new Error(`guns3d: the ${row.kind} ${row.id} holds the gun ${g.name} as the holder ${body.kind}, which the sheet's holders have not: ${Object.keys(sheet.holders).join(', ')}`)
        if (!plugins.item3d.ready(entry.item)) continue
        let h = held.get(row.id)
        if (h && (h.name !== g.name || h.root !== body.root || h.item !== entry.item)) { drop(row.id); h = undefined }
        if (!h) held.set(row.id, (h = make(plugins, row, g.name, entry, body.kind, body.root)))
        h.limp = body.limp
        h.poles = holder.poles
        seen.add(row.id)
        draw(plugins, h, row, sheet, holder)
      }
      for (const id of [...held.keys()]) if (!seen.has(id)) drop(id)
    },
    afterTick(plugins: Plugins) {
      if (!started) return
      for (const row of plugins.wire.rows as Row[]) {
        const h = held.get(row.id)
        if (!h) continue
        h.object.updateMatrixWorld(true)
        throwAll(plugins, h, row)
        const entry = gunOf(plugins.wire, h.name)
        const drawn = (numbers: any): Drawn => ({ plugins, row, at: 'gun', gun: row.data.gun, entry, name: h.name, numbers, object: h.object, point: p => pointOf(h, p), THREE: T! })
        h.last = drawn(undefined)
        const words = looks(entry, h.name)
        for (const { behavior, numbers } of words) behavior.frame?.(drawn(numbers))
        for (const f of row.data.gun.fired as Fired[]) {
          if (f.id <= h.drawn) continue
          for (const { behavior, numbers } of words) behavior.shot?.(drawn(numbers), f)
        }
        h.drawn = Math.max(h.drawn, row.data.gun.shots)
      }
    },
    limbs(id: number): Limb[] {
      const h = held.get(id)
      if (!h || h.limp) return []
      return h.reaching.map(hand => ({ bones: ARMS[hand], pole: h.poles[hand], target: h.targets[hand] }))
    },
    object(id: number): THREE.Object3D | undefined {
      return held.get(id)?.object
    },
    // The holder's sight this frame, for a gun with sights: its frame (the aim frame at the sight), how far down the
    // sights the holder is (the row's `sighted`) and the sights word's field of view.
    sight(id: number, plugins: Plugins): { frame: THREE.Matrix4; sighted: number; fov: number } | undefined {
      const h = held.get(id)
      if (!h || h.limp) return undefined
      const row = (plugins.wire.rows as Row[]).find(r => r.id === id)
      if (!row) return undefined
      const down = sightsOf(plugins, h.name, row.data.gun)
      if (!down) return undefined
      return { frame: h.sight.clone(), sighted: row.data.gun.sighted, fov: down.fov }
    },
    // The holder's scope view this frame, for a gun with a sights word that switches a view: its field of view and how
    // far it is switched on, the row's `scoped`.
    scope(id: number, plugins: Plugins): { fov: number; k: number } | undefined {
      const h = held.get(id)
      if (!h || h.limp) return undefined
      const row = (plugins.wire.rows as Row[]).find(r => r.id === id)
      if (!row) return undefined
      return sightsAsk<{ fov: number; k: number }>(plugins, h.name, row.data.gun, 'view')
    },
    close() {
      for (const id of [...held.keys()]) drop(id)
      for (const m of onMounts.values()) gone(m.last)
      onMounts.clear()
      table = undefined
      started = false
      checked = false
      watched.clear()
    },
  }
  return me
}
