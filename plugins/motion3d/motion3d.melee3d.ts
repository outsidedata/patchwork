// motion3d's mod for melee3d (`addons/scenemanager`'s Mods): the word `motion3d`, a body motion3d plays, so melee3d
// meets its blade and its limbs where motion3d draws them. A scene names it in `world.melee3d.mods.behaviors:
// ['motion3d']`, and a kind of `world.melee3d.kinds` that gives `{ motion3d: {} }` is one.
//
// Its numbers, a weapon's of melee3d's file, or its kind's own for a row that fights with none: `strikers`, `{ <striker>:
// { limb, from, to } }`, the body's own limbs that land blows: each by its own name, the limb of a clip's strike it is
// (`handL`, `handR`, `footL`, `footR`, as motion3d's `blowOf` names the limb that strikes), and the two bones of the posed
// skeleton it runs between, a fist from the forearm to the knuckles, a shin from the knee to the toes.
//
// The body is posed as motion3d's browser half draws it from the row's fields (motion3d's `posed`, in the body's
// frame), then turned by its yaw, tilted by its `tilt` and moved to its place (its `reads.pos`), as motion3d's
// page sets its root. A body lying limp (its `reads.limp`) has no blade and no limb.
//   hand      where what it carries this step (motion3d's `carrying`) is held: its carry's anchor bone, moved by the anchor's
//             `at` and turned by its `turn`, and the way the thing points from there, up its own length.
//   blades    the striker of the clip the body swings with (`swinging`'s clip, whether or not its blow is open yet, so
//             its ends stand somewhere on the step before the blow opens): the one of `strikers` whose `limb` is the limb
//             that clip's strike is read by (`blowOf`), its guard the bone `from` and its tip the bone `to`. A clip whose
//             limb no striker is has none.
//   limbs     each of melee3d's limbs the row's `off` (dismember3d's) does not list, from the joint `from` to
//             the joint `to`.
//   swinging  the clip on the upper half while it has weight, else the body's clip, whichever has a `blow`
//             window (its rig's markers): open while the playhead is inside it, its strike the clip's strike
//             (motion3d's `blowOf`) less the playhead.
import type { Row, W } from '#engine/engine.ts'
import type { Wire } from '#engine/browser.ts'
import type { Body, Blade, Limb, Swinging } from '#plugins/melee3d/melee3d.sim.ts'
import { Euler, Matrix4, Quaternion, Vector3 } from 'three'
import { blowOf, open, playKind, posed, readsOf, timesOf } from './motion3d.play.ts'
import { carrying } from './motion3d.sim.ts'

const DEG = Math.PI / 180
type Numbers = { strikers?: Record<string, { limb: string; from: string; to: string }> }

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
  hand(from, me) {
    if (limpOf(from, me)) return null
    const held = carrying(reading(from), me)
    if (!held) return null
    const { anchor } = held.carry
    const grip = unscaled(bone(posed(from, me), anchor.bone, me)).multiply(offset(anchor.at, anchor.turn))
    const place = placer(from, me)
    const at = place(new Vector3().setFromMatrixPosition(grip)), up = place(new Vector3(0, 1, 0).applyMatrix4(grip))
    return { at, way: up.map((v, i) => v - at[i]) }
  },
  blades: (from, me, n: Numbers): Blade[] => (limpOf(from, me) ? [] : strikerOf(from, me, n)),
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
