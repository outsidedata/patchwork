// motion3d's mod for melee3d (`addons/scenemanager`'s Mods): the word `motion3d`, a body motion3d plays, so melee3d
// meets its blade and its limbs where motion3d draws them. A scene names it in `world.melee3d.mods.behaviors:
// ['motion3d']`, and a kind of `world.melee3d.kinds` that gives `{ motion3d: { blades } }` is one.
//
// Its numbers: `blades`, `{ <prop>: { glb } }`, the props of the body's motion3d kind that are blades, each by the
// name its carries hold it by, and `glb`, a loader `binary` entry of the prop's own file, whose `guard` and `tip`
// empties are the blade's two ends (a prop with neither throws, naming it); and `strikers`, `{ <striker>: { limb,
// from, to } }`, the body's own limbs that land blows with nothing in the hand: each by its own name, the limb of a
// clip's strike it is (`handL`, `handR`, `footL`, `footR`, as motion3d's `blowOf` names the limb that strikes), and
// the two bones of the posed skeleton it runs between, a fist from the forearm to the knuckles, a shin from the
// knee to the toes.
//
// The body is posed as motion3d's browser half draws it from the row's fields (motion3d's `posed`, in the body's
// frame), then turned by its yaw, tilted by its `tilt` and moved to its place (its `reads.pos`), as motion3d's
// page sets its root. A body lying limp (its `reads.limp`) has no blade and no limb.
//   blades    the blade the body carries this step (motion3d's `carrying`), when its carry's prop is one of
//             `blades`: the prop set by its carry's anchor as the page sets it (ik3d's `anchor`): the anchor
//             bone's frame, its scale taken off, moved by the anchor's `at` and turned by its `turn` (degrees,
//             an XYZ Euler), the prop's anchor point laid there; carried at less than a whole share, eased from
//             where the kind's own `props` hang it on its bone by that share, place and turn, as the page eases
//             it. Its guard and tip are the prop's empties where it stands. It is read off the pose the clips
//             leave: a carry the page aims (a loop held up with an aim) it reads before the aim's turn. With no
//             blade carried, the striker of the clip the body swings with (`swinging`'s clip, whether or not
//             its blow is open yet, so its ends stand somewhere on the step before the blow opens): the one of
//             `strikers` whose `limb` is the limb that clip's strike is read by (`blowOf`), its guard the bone
//             `from` and its tip the bone `to`. A clip whose limb no striker is has none.
//   limbs     each of melee3d's limbs the row's `off` (dismember3d's) does not list, from the joint `from` to
//             the joint `to`.
//   swinging  the clip on the upper half while it has weight, else the body's clip, whichever has a `blow`
//             window (its rig's markers): open while the playhead is inside it, its strike the clip's strike
//             (motion3d's `blowOf`) less the playhead.
import type { Row, W } from '#engine/engine.ts'
import type { Wire } from '#engine/browser.ts'
import type { Body, Blade, Limb, Swinging } from '#plugins/melee3d/melee3d.sim.ts'
import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { binary } from '#plugins/loader/loader.sim.ts'
import { blowOf, numbersOf, open, playKind, posed, propName, readsOf, timesOf } from './motion3d.play.ts'
import { carrying } from './motion3d.sim.ts'

const DEG = Math.PI / 180
type Numbers = { blades?: Record<string, { glb: string }>; strikers?: Record<string, { limb: string; from: string; to: string }> }

// The rows as a rule's `w` hands them, read off a page's wire, for the helpers that read the world through one.
function reading(from: W | Wire): W {
  if ('find' in from) return from
  const wire = from
  const refuse = (what: string) => () => { throw new Error(`motion3d's mod of melee3d reading the page's rows does not ${what}`) }
  return {
    world: wire.scene.world ?? {},
    all: (kind: string) => wire.rows.filter(r => r.kind === kind),
    get: (id: number): Row => {
      const r = wire.rows.find(r => r.id === id)
      if (!r) throw new Error(`no row ${id} in this packet`)
      return r
    },
    find: (kind: string, pred: (r: Row) => boolean = () => true) => {
      const r = wire.rows.find(r => r.kind === kind && pred(r))
      if (!r) throw new Error(`no ${kind} matches in this packet`)
      return r
    },
    spawn: refuse('spawn'), end: refuse('end'), call: refuse('call'), die: refuse('roll'),
  } as unknown as W
}

// Each empty of a prop's glb, by name, as its matrix in the frame of the prop's root, made once per copy of the bytes.
const empties = new WeakMap<Uint8Array, Map<string, Matrix4>>()
function emptiesOf(bytes: Uint8Array): Map<string, Matrix4> {
  let got = empties.get(bytes)
  if (got) return got
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const length = view.getUint32(12, true)
  const gltf = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)))
  const nodes: any[] = gltf.nodes ?? []
  const parent = new Map<number, number>()
  nodes.forEach((n, i) => { for (const c of n.children ?? []) parent.set(c, i) })
  const local = (n: any) => (n.matrix
    ? new Matrix4().fromArray(n.matrix)
    : new Matrix4().compose(new Vector3().fromArray(n.translation ?? [0, 0, 0]), new Quaternion().fromArray(n.rotation ?? [0, 0, 0, 1]), new Vector3().fromArray(n.scale ?? [1, 1, 1])))
  got = new Map()
  nodes.forEach((n, i) => {
    const m = local(n)
    for (let p = parent.get(i); p !== undefined; p = parent.get(p)) m.premultiply(local(nodes[p]))
    if (typeof n.name === 'string') got!.set(n.name, m)
  })
  empties.set(bytes, got)
  return got
}

// The empty of a prop whose name ends with `suffix`, as the page finds a carry's points.
function empty(found: Map<string, Matrix4>, suffix: string, prop: string): Matrix4 {
  for (const [name, m] of found) if (name.endsWith(suffix)) return m
  throw new Error(`motion3d's blade ${prop}: its glb has no empty ending ${suffix}`)
}

// A bone's matrix in the body's frame with its scale taken off.
function unscaled(m: Matrix4): Matrix4 {
  const p = new Vector3(), q = new Quaternion()
  m.decompose(p, q, new Vector3())
  return new Matrix4().compose(p, q, new Vector3(1, 1, 1))
}
const offset = (at: number[], turn: number[]) =>
  new Matrix4().compose(new Vector3().fromArray(at), new Quaternion().setFromEuler(new Euler(turn[0] * DEG, turn[1] * DEG, turn[2] * DEG, 'XYZ')), new Vector3(1, 1, 1))

// A point in the body's frame placed in the world: turned by its yaw, tilted by its `tilt`, moved to its place.
function placer(from: W | Wire, me: Row) {
  const d = me.data
  const reads = readsOf(from, playKind(me))
  const pos: number[] = d[reads.pos] ?? [0, 0, 0]
  const yaw: number = d[reads.yaw] ?? 0
  const tilt = Array.isArray(d.tilt) ? new Quaternion(d.tilt[0], d.tilt[1], d.tilt[2], d.tilt[3]) : null
  const c = Math.cos(yaw), s = Math.sin(yaw)
  return (p: Vector3): number[] => {
    const v = new Vector3(p.z * s + p.x * c, p.y, p.z * c - p.x * s)
    if (tilt) v.applyQuaternion(tilt)
    return [pos[0] + v.x, pos[1] + v.y, pos[2] + v.z]
  }
}

const limpOf = (from: W | Wire, me: Row) => !!me.data[readsOf(from, playKind(me)).limp]

// The bone a pose holds by its bare name, or a throw naming the kind.
function bone(pose: Map<string, Matrix4>, name: string, me: Row): Matrix4 {
  const m = pose.get(name)
  if (!m) throw new Error(`melee3d: ${playKind(me)}'s glb has no joint ${name}`)
  return m
}

// The clip the body swings with and its playhead: the clip on the upper half while it has weight, when that clip
// has a `blow` window, else the body's clip, when it has one; or null.
function swingOf(from: W | Wire, me: Row): { clip: string; t: number } | null {
  const d = me.data
  const blows = (clip: string) => timesOf(from, me, clip).windows.some(win => win.name === 'blow')
  if (typeof d.upper === 'string' && d.upperW > 0 && blows(d.upper)) return { clip: d.upper, t: d.upperT }
  return typeof d.clip === 'string' && blows(d.clip) ? { clip: d.clip, t: d.clipT } : null
}

// The striker of the clip the body swings with: the one of `strikers` whose limb its strike is read by.
function strikerOf(from: W | Wire, me: Row, n: Numbers): Blade[] {
  if (!n.strikers) return []
  const playing = swingOf(from, me)
  if (!playing) return []
  const { limb } = blowOf(from, me, playing.clip)
  const found = Object.entries(n.strikers).find(([, s]) => s.limb === limb)
  if (!found) return []
  const [striker, s] = found
  const pose = posed(from, me)
  const place = placer(from, me)
  const at = (name: string) => place(new Vector3().setFromMatrixPosition(bone(pose, name, me)))
  return [{ blade: striker, guard: at(s.from), tip: at(s.to) }]
}

const motion3d: Body = {
  blades(from, me, n: Numbers): Blade[] {
    if (limpOf(from, me)) return []
    const held = carrying(reading(from), me)
    const blade = held && n.blades?.[held.carry.prop]
    if (!held || !blade) return strikerOf(from, me, n)
    const { carry, weight } = held
    const pose = posed(from, me)
    const points = emptiesOf(binary(from, blade.glb))
    // The prop's root: its anchor point laid on the anchor bone's frame moved by `at` and turned by `turn`.
    let root = unscaled(bone(pose, carry.anchor.bone, me)).multiply(offset(carry.anchor.at, carry.anchor.turn)).multiply(empty(points, carry.anchor.point, carry.prop).clone().invert())
    if (weight < 1) {
      const kind = playKind(me)
      const hung = (numbersOf(from, kind).props ?? []).find(p => propName(p) === carry.prop)
      if (!hung) throw new Error(`melee3d: ${kind} carries ${carry.prop} at a share, and its world.motion3d.kinds.${kind}.props hang no ${carry.prop} to ease it from`)
      const from0 = unscaled(bone(pose, hung.bone, me)).multiply(offset(hung.at, hung.turn))
      const p0 = new Vector3(), q0 = new Quaternion(), s0 = new Vector3(), p1 = new Vector3(), q1 = new Quaternion(), s1 = new Vector3()
      from0.decompose(p0, q0, s0)
      root.decompose(p1, q1, s1)
      root = new Matrix4().compose(p0.lerp(p1, weight), q0.slerp(q1, weight), s0.lerp(s1, weight))
    }
    const place = placer(from, me)
    const end = (suffix: string) => place(new Vector3().setFromMatrixPosition(root.clone().multiply(empty(points, suffix, carry.prop))))
    return [{ blade: carry.prop, guard: end('guard'), tip: end('tip') }]
  },
  limbs(from, me, _n, limbs): Limb[] {
    if (limpOf(from, me)) return []
    const pose = posed(from, me)
    const place = placer(from, me)
    const off = (me.data.off ?? []) as string[]
    const at = (name: string) => place(new Vector3().setFromMatrixPosition(bone(pose, name, me)))
    return Object.entries(limbs).filter(([limb]) => !off.includes(limb)).map(([limb, l]) => ({ limb, a: at(l.from), b: at(l.to), radius: l.radius }))
  },
  limp(from, me, _n) {
    return limpOf(from, me)
  },
  swinging(from, me, _n): Swinging | null {
    const playing = swingOf(from, me)
    if (!playing) return null
    const { clip, t } = playing
    return { swing: clip, open: open(from, me, clip, t).includes('blow'), strike: blowOf(from, me, clip).t - t }
  },
}

export const behaviors = (): Record<string, Body> => ({ motion3d })
