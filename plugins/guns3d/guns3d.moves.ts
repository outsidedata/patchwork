// guns3d's moves: what a person holding a gun does with it and their two hands, as cues on a timeline. A move is one
// file, `<name>.move.json`, a `json` entry of the scene's loader catalogue; the library keeps them
// (`$PATCHWORK_LIBRARY/guns3d/moves/`) and a game copies in the ones it plays. A gun of the sheet names its moves by
// role (`guns3d.sheet.ts`, `moves`: `{ reload: "rifle reload" }`), so two guns can share a move or each have its own.
// This file is pure arithmetic, no three.js: the server reads a move's length and its `done`, the page plays it, and
// the workshop edits it, each through these functions.
//
// A move:
//   length  seconds it runs, above 0
//   loop    true for a carry (a way the gun is held: ready, aimed, lowered, run with), played round and round for as
//           long as it is the holder's carry; false for an act (a reload, an inspect) or a shot, played once
//   done    seconds in at which the game counts the act done (a reload's magazine in), from 0 to `length`
//   fade    `[in, out]`, seconds it is faded in over what is under it from its start, and out over its last `out`;
//           a carry fades in over `in` when it becomes the holder's carry, and its `out` is unused
//   and its channels, each a list of keys in time order, each key's time in seconds from 0 to `length`. A channel the
//   move leaves out is not the move's: what is under it shows through. Between two keys a value goes from the first
//   to the second along the second's ease; before the first key it is the first's, after the last the last's.
//     hands   `{ left?, right? }`, each `[[t, place, ease], …]`: where the hand is. A place is `{ gun: <point> }`, a
//             point of the gun (the sheet's gun `points`), or `{ body: <point> }`, a point of the holder (the
//             sheet's holder `points`). The hand's palm stands on the point turned as the point is turned, and the
//             hand goes from one place to the next as the two stand that frame, so it rides a moving gun.
//     grips   `{ left?, right? }`, each `[[t, shape, ease], …]`: the hand's fingers, a shape of the sheet's
//             `grips` (`open`, `grip`, `pinch`), going from one shape to the next
//     gun     `[[t, at, turn, ease], …]`: the gun moved from where the hand holds it by its grip, about the grip, `at`
//             [x, y, z] metres and `turn` [x, y, z] degrees (XYZ) in the gun's own frame (x right, y up, z back)
//     body    `[[t, { <bone>: [x, y, z] }, ease], …]`: bones of the holder turned from where its clip has them,
//             degrees (XYZ) in each bone's own frame, each named by the end of its name (`Spine1`, `Head`); every
//             key names the same bones
//     clips   `[[t, clip], …]`: a clip of the gun's own (the item's, `item3d`'s `pose`) started at `t`, posed at the
//             seconds since until the next key starts another
//     parts   `[[t, does, point, …], …]`, what happens to a part of the gun, each part named by a point it carries
//             (the sheet's gun point on that part's bone, `magazine`):
//               `[t, "grab", point, hand]`   the part leaves the gun and rides the hand, its point in the palm
//               `[t, "drop", point, effect, way]`   the part, held or in the gun, is let go: it is hidden, and the
//                                            effect `effect` of the scene's effects file is thrown where it was,
//                                            along `way` [x, y, z] in the gun's kit frame (x right, y toward the
//                                            muzzle, z up)
//               `[t, "take", point, hand]`   a part let go comes back, in the hand, its point in the palm (a fresh
//                                            magazine from a pouch)
//               `[t, "seat", point]`         the part held goes back into the gun, posed by the gun's clips again
//             Every part starts in the gun. `grab` needs it in the gun, `drop` in the gun or held, `take` let go,
//             `seat` held; every move ends with every part back in the gun, and a carry drops none.
//     throws  `[[t, effect, point, way], …]`: the effect thrown at the gun's point along `way` in the kit frame (a
//             spent case out of the port); an act's or a shot's, never a carry's
// An ease is `linear`, `in` (slow, then fast), `out` (fast, then slow), `both` (slow at each end) or `step` (the
// first value until the key, then the second).
//
// `check(move, name)` throws a sentence naming the move, the channel and the key for a move that is none of this.
// `at(move, t)` is the seconds into the move's own timeline `t` seconds after it began: round and round for a carry,
// held at `length` for an act. `weight(move, t)` is how much of it shows over what is under it, 0 to 1. `posed(move, t)`
// is every channel at that moment (Posed, below). `passed(move, from, to)` is the drops and throws whose moment lies
// in (from, to], played once each as the playhead passes them.
//
// Turns are carried as quaternions `[x, y, z, w]`, made from degrees XYZ as three.js's Euler 'XYZ' makes them, and
// gone between along the short arc.

export const EASES = ['linear', 'in', 'out', 'both', 'step'] as const
export type Ease = (typeof EASES)[number]
export const HANDS = ['left', 'right'] as const
export type Hand = (typeof HANDS)[number]
export type Place = { gun: string } | { body: string }
export type HandKey = [number, Place, Ease]
export type GripKey = [number, string, Ease]
export type GunKey = [number, number[], number[], Ease]
export type BodyKey = [number, Record<string, number[]>, Ease]
export type ClipKey = [number, string]
export type PartKey = [number, 'grab', string, Hand] | [number, 'drop', string, string, number[]] | [number, 'take', string, Hand] | [number, 'seat', string]
export type ThrowKey = [number, string, string, number[]]
export type Move = {
  length: number
  loop: boolean
  done: number
  fade: [number, number]
  hands?: Partial<Record<Hand, HandKey[]>>
  grips?: Partial<Record<Hand, GripKey[]>>
  gun?: GunKey[]
  body?: BodyKey[]
  clips?: ClipKey[]
  parts?: PartKey[]
  throws?: ThrowKey[]
}
export const CHANNELS = ['hands', 'grips', 'gun', 'body', 'clips', 'parts', 'throws'] as const
const FIELDS = new Set(['length', 'loop', 'done', 'fade', ...CHANNELS])

export type Quat = [number, number, number, number]
// A value between two keys: the key before, the key after and how far between, eased.
export type Between<V> = { from: V; to: V; s: number }
// Where a part is at a moment: in the gun, in a hand, or let go.
export type PartState = 'seated' | 'gone' | { held: Hand }
// Every channel of a move at a moment. A channel the move leaves out is undefined.
export type Posed = {
  hands: Partial<Record<Hand, Between<Place>>>
  grips: Partial<Record<Hand, Between<string>>>
  gun?: { at: number[]; turn: Quat }
  body?: Record<string, Quat>
  clip?: { clip: string; t: number }
  parts: Record<string, PartState>
}
// A drop or a throw the playhead passed: the effect, thrown at the point along the way in the kit frame, and for a
// drop the part it lets go.
export type Passed = { t: number; effect: string; point: string; way: number[]; drops: boolean }

const DEG = Math.PI / 180
const said = (v: unknown) => JSON.stringify(v)
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const triple = (v: unknown): v is number[] => Array.isArray(v) && v.length === 3 && v.every(finite)
const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const named = (v: unknown): v is string => typeof v === 'string' && v.length > 0

// An ease's share at `s`, 0 to 1.
export function eased(ease: Ease, s: number): number {
  const x = Math.min(1, Math.max(0, s))
  if (ease === 'linear') return x
  if (ease === 'in') return x * x
  if (ease === 'out') return 1 - (1 - x) * (1 - x)
  if (ease === 'both') return x * x * (3 - 2 * x)
  return x < 1 ? 0 : 1
}

// Degrees XYZ as a quaternion, as three.js's Euler 'XYZ'.
export function quat(deg: number[]): Quat {
  const [x, y, z] = deg.map(d => (d * DEG) / 2)
  const c1 = Math.cos(x), c2 = Math.cos(y), c3 = Math.cos(z)
  const s1 = Math.sin(x), s2 = Math.sin(y), s3 = Math.sin(z)
  return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3]
}

// The short arc from `a` to `b`, `s` of the way.
export function slerp(a: Quat, b: Quat, s: number): Quat {
  let [bx, by, bz, bw] = b
  let cos = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw
  if (cos < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; cos = -cos }
  let k0 = 1 - s, k1 = s
  if (cos < 0.9999) {
    const angle = Math.acos(cos), sin = Math.sin(angle)
    k0 = Math.sin((1 - s) * angle) / sin
    k1 = Math.sin(s * angle) / sin
  }
  const q: Quat = [a[0] * k0 + bx * k1, a[1] * k0 + by * k1, a[2] * k0 + bz * k1, a[3] * k0 + bw * k1]
  const l = Math.hypot(...q)
  return [q[0] / l, q[1] / l, q[2] / l, q[3] / l]
}

export const lerp = (a: number[], b: number[], s: number) => a.map((v, i) => v + (b[i] - v) * s)

function place(v: unknown): v is Place {
  if (!plain(v)) return false
  const keys = Object.keys(v)
  return keys.length === 1 && (keys[0] === 'gun' || keys[0] === 'body') && named(v[keys[0]])
}

export function check(move: unknown, name: string): asserts move is Move {
  const at = `guns3d: the move ${name}`
  if (!plain(move)) throw new Error(`${at} is ${said(move)}, and a move is { length, loop, done, fade, ${CHANNELS.join(', ')} }`)
  for (const k of Object.keys(move)) if (!FIELDS.has(k)) throw new Error(`${at} has ${k}, and a move is { length, loop, done, fade, ${CHANNELS.join(', ')} }`)
  const length = move.length
  if (!finite(length) || !(length > 0)) throw new Error(`${at} has a length of ${said(length)}, and it is seconds above 0`)
  if (typeof move.loop !== 'boolean') throw new Error(`${at} has a loop of ${said(move.loop)}, and it is true for a carry, false for an act or a shot`)
  if (!finite(move.done) || move.done < 0 || move.done > length) throw new Error(`${at} is done at ${said(move.done)}, and it is seconds from 0 to its length, ${length}`)
  const fade = move.fade
  if (!Array.isArray(fade) || fade.length !== 2 || !fade.every(f => finite(f) && f >= 0) || fade[0] + fade[1] > length) throw new Error(`${at} fades ${said(fade)}, and it is [in, out], seconds, together no longer than its length`)
  // a channel's keys: a list, each a list whose first is its time, in order, within the length
  const keys = (channel: string, v: unknown, each: (key: unknown[], where: string) => void) => {
    if (!Array.isArray(v)) throw new Error(`${at}'s ${channel} is ${said(v)}, and it is a list of keys`)
    let last = -Infinity
    v.forEach((key, i) => {
      const where = `${at}'s ${channel} key ${i}`
      if (!Array.isArray(key)) throw new Error(`${where} is ${said(key)}, and a key is a list whose first is its time`)
      const t = key[0]
      if (!finite(t) || t < 0 || t > length) throw new Error(`${where} is at ${said(t)}, and it is seconds from 0 to the move's length, ${length}`)
      if (t < last) throw new Error(`${where} is at ${t}, before the key before it at ${last}: a channel's keys are in time order`)
      last = t
      each(key, where)
    })
    if (!v.length) throw new Error(`${at}'s ${channel} has no key: leave a channel out when the move does not move it`)
  }
  const ease = (v: unknown, where: string) => {
    if (!(EASES as readonly unknown[]).includes(v)) throw new Error(`${where} eases ${said(v)}, and an ease is ${EASES.join(', ')}`)
  }
  const handed = (channel: string, v: unknown, each: (key: unknown[], where: string) => void) => {
    if (!plain(v)) throw new Error(`${at}'s ${channel} is ${said(v)}, and it is { left?, right? }, each a list of keys`)
    for (const [hand, list] of Object.entries(v)) {
      if (!(HANDS as readonly string[]).includes(hand)) throw new Error(`${at}'s ${channel} has ${hand}, and it is { left?, right? }`)
      keys(`${channel}.${hand}`, list, each)
    }
  }
  if (move.hands !== undefined) handed('hands', move.hands, (k, where) => {
    if (k.length !== 3 || !place(k[1])) throw new Error(`${where} is ${said(k)}, and a hand's key is [t, { gun: <point> } or { body: <point> }, ease]`)
    ease(k[2], where)
  })
  if (move.grips !== undefined) handed('grips', move.grips, (k, where) => {
    if (k.length !== 3 || !named(k[1])) throw new Error(`${where} is ${said(k)}, and a grip's key is [t, shape, ease]`)
    ease(k[2], where)
  })
  if (move.gun !== undefined) keys('gun', move.gun, (k, where) => {
    if (k.length !== 4 || !triple(k[1]) || !triple(k[2])) throw new Error(`${where} is ${said(k)}, and the gun's key is [t, [x, y, z] metres, [x, y, z] degrees, ease]`)
    ease(k[3], where)
  })
  if (move.body !== undefined) {
    let bones: string | undefined
    keys('body', move.body, (k, where) => {
      if (k.length !== 3 || !plain(k[1]) || !Object.keys(k[1]).length || !Object.values(k[1]).every(triple)) throw new Error(`${where} is ${said(k)}, and the body's key is [t, { <bone>: [x, y, z] degrees }, ease]`)
      const these = Object.keys(k[1]).sort().join(', ')
      if (bones !== undefined && these !== bones) throw new Error(`${where} turns ${these}, and the keys before it turn ${bones}: every key of the body names the same bones`)
      bones = these
      ease(k[2], where)
    })
  }
  if (move.clips !== undefined) keys('clips', move.clips, (k, where) => {
    if (k.length !== 2 || !named(k[1])) throw new Error(`${where} is ${said(k)}, and a clip's key is [t, clip]`)
  })
  if (move.parts !== undefined) {
    const state = new Map<string, PartState>()
    keys('parts', move.parts, (k, where) => {
      const [, does, point] = k
      if (!named(point)) throw new Error(`${where} names the part ${said(point)}, and a part is named by a point it carries`)
      const now = state.get(point) ?? 'seated'
      const hand = (v: unknown) => { if (!(HANDS as readonly unknown[]).includes(v)) throw new Error(`${where} names the hand ${said(v)}, and a hand is left or right`) }
      if (does === 'grab') {
        if (k.length !== 4) throw new Error(`${where} is ${said(k)}, and a grab is [t, "grab", point, hand]`)
        hand(k[3])
        if (now !== 'seated') throw new Error(`${where} grabs ${point}, which is not in the gun then`)
        state.set(point, { held: k[3] as Hand })
      } else if (does === 'drop') {
        if (k.length !== 5 || !named(k[3]) || !triple(k[4])) throw new Error(`${where} is ${said(k)}, and a drop is [t, "drop", point, effect, [x, y, z] way]`)
        if (now === 'gone') throw new Error(`${where} drops ${point}, which is already let go`)
        state.set(point, 'gone')
      } else if (does === 'take') {
        if (k.length !== 4) throw new Error(`${where} is ${said(k)}, and a take is [t, "take", point, hand]`)
        hand(k[3])
        if (now !== 'gone') throw new Error(`${where} takes ${point}, which is not let go then: drop it first`)
        state.set(point, { held: k[3] as Hand })
      } else if (does === 'seat') {
        if (k.length !== 3) throw new Error(`${where} is ${said(k)}, and a seat is [t, "seat", point]`)
        if (now === 'seated' || now === 'gone') throw new Error(`${where} seats ${point}, which is not in a hand then`)
        state.set(point, 'seated')
      } else throw new Error(`${where} does ${said(does)}, and a part is grabbed, dropped, taken or seated`)
    })
    for (const [point, s] of state) if (s !== 'seated') throw new Error(`${at} ends with ${point} ${s === 'gone' ? 'let go' : `in the ${s.held} hand`}: a move ends with every part back in the gun`)
  }
  if (move.loop && (move.throws !== undefined || (move.parts as PartKey[] | undefined)?.some(k => k[1] === 'drop'))) throw new Error(`${at} is a carry and throws or drops: a carry plays round and round, and what is thrown at a moment is an act's or a shot's`)
  if (move.throws !== undefined) keys('throws', move.throws, (k, where) => {
    if (k.length !== 4 || !named(k[1]) || !named(k[2]) || !triple(k[3])) throw new Error(`${where} is ${said(k)}, and a throw is [t, effect, point, [x, y, z] way]`)
  })
}

// The seconds into a move's timeline `t` seconds after it began.
export function at(move: Move, t: number): number {
  if (move.loop) return ((t % move.length) + move.length) % move.length
  return Math.min(Math.max(t, 0), move.length)
}

// How much of a move shows over what is under it, `t` seconds after it began.
export function weight(move: Move, t: number): number {
  const [fin, fout] = move.fade
  const up = fin > 0 ? eased('both', t / fin) : 1
  if (move.loop) return up
  const down = fout > 0 ? eased('both', (move.length - t) / fout) : t <= move.length ? 1 : 0
  return Math.min(up, down)
}

// The two keys round `t` and how far between, eased by the later; undefined for no keys.
function round<K extends unknown[]>(list: K[] | undefined, t: number, ease: (k: K) => Ease): { from: K; to: K; s: number } | undefined {
  if (!list?.length) return undefined
  let i = 0
  while (i < list.length && (list[i][0] as number) <= t) i++
  if (i === 0) return { from: list[0], to: list[0], s: 0 }
  if (i === list.length) return { from: list[i - 1], to: list[i - 1], s: 0 }
  const a = list[i - 1], b = list[i]
  const t0 = a[0] as number, t1 = b[0] as number
  return { from: a, to: b, s: t1 > t0 ? eased(ease(b), (t - t0) / (t1 - t0)) : 1 }
}

// Every channel of a move `t` seconds into its timeline (`at`).
export function posed(move: Move, t: number): Posed {
  const out: Posed = { hands: {}, grips: {}, parts: {} }
  for (const hand of HANDS) {
    const h = round(move.hands?.[hand], t, k => k[2])
    if (h) out.hands[hand] = { from: h.from[1], to: h.to[1], s: h.s }
    const g = round(move.grips?.[hand], t, k => k[2])
    if (g) out.grips[hand] = { from: g.from[1], to: g.to[1], s: g.s }
  }
  const g = round(move.gun, t, k => k[3])
  if (g) out.gun = { at: lerp(g.from[1], g.to[1], g.s), turn: slerp(quat(g.from[2]), quat(g.to[2]), g.s) }
  const b = round(move.body, t, k => k[2])
  if (b) {
    out.body = {}
    for (const bone of Object.keys(b.from[1])) out.body[bone] = slerp(quat(b.from[1][bone]), quat(b.to[1][bone]), b.s)
  }
  if (move.clips?.length) {
    let started: ClipKey | undefined
    for (const k of move.clips) if (k[0] <= t) started = k
    if (started) out.clip = { clip: started[1], t: t - started[0] }
  }
  for (const k of move.parts ?? []) {
    if (k[0] > t) break
    if (k[1] === 'grab' || k[1] === 'take') out.parts[k[2]] = { held: k[3] }
    else if (k[1] === 'drop') out.parts[k[2]] = 'gone'
    else out.parts[k[2]] = 'seated'
  }
  return out
}

// The drops and throws whose moment lies in (from, to], in time order.
export function passed(move: Move, from: number, to: number): Passed[] {
  const out: Passed[] = []
  for (const k of move.parts ?? []) if (k[1] === 'drop' && k[0] > from && k[0] <= to) out.push({ t: k[0], effect: k[3], point: k[2], way: k[4], drops: true })
  for (const k of move.throws ?? []) if (k[0] > from && k[0] <= to) out.push({ t: k[0], effect: k[1], point: k[2], way: k[3], drops: false })
  return out.sort((a, b) => a.t - b.t)
}

// Every gun point, holder point, grip shape and gun clip a move names, for the sheet to check against.
export function names(move: Move): { gun: Set<string>; body: Set<string>; grips: Set<string>; clips: Set<string>; effects: Set<string>; bones: Set<string> } {
  const out = { gun: new Set<string>(), body: new Set<string>(), grips: new Set<string>(), clips: new Set<string>(), effects: new Set<string>(), bones: new Set<string>() }
  for (const hand of HANDS) {
    for (const k of move.hands?.[hand] ?? []) {
      if ('gun' in k[1]) out.gun.add(k[1].gun)
      else out.body.add(k[1].body)
    }
    for (const k of move.grips?.[hand] ?? []) out.grips.add(k[1])
  }
  for (const k of move.body ?? []) for (const bone of Object.keys(k[1])) out.bones.add(bone)
  for (const k of move.clips ?? []) out.clips.add(k[1])
  for (const k of move.parts ?? []) {
    out.gun.add(k[2])
    if (k[1] === 'drop') out.effects.add(k[3])
  }
  for (const k of move.throws ?? []) {
    out.effects.add(k[1])
    out.gun.add(k[2])
  }
  return out
}
