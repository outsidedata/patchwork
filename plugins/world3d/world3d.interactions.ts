// The sums of a place's interactions, the same on the server (`world3d.sim.ts`, `world3d.shapes3d.ts`) and the page
// (`world3d.plugin.ts`). The place's interactions file (pro-ng's `<place>.interactions.json`, the part `interactions`)
// holds every kit thing a player can use, by its whole name: `at`, the point it is used from, and `reach`, metres from
// it on the ground within which it is offered; `start`, the state it is placed in; `states`, each `{ clip, word }`
// (the clip that brings the thing into it, held at its end while it stays; the word a player is shown for using it
// while it is there); `next`, the state each goes to when used; `clips`, each state's clip's
// `seconds`; and `bones`, each bone a state's clip moves, by its skin joint node: its `pivot` [x, y, z] and how each
// clip moves it, `turn` [[seconds, degrees round up]] (round `axis` [x, y, z] where it has one, a boom lifting) and
// `slide` { way, keys: [[seconds, metres]] }, linear between keys as the glb's animations are. All in three's axes, y up.
//
// A thing is held, on the `world3d` row, as `{ state, t }`: its state and the seconds into that state's clip.
//
// A link is a place of the place's nav file (pro-ng's `<place>.nav.json`) whose data names a `world3d_trigger` and a `world3d_target`,
// each a thing's whole name, as the solver that placed both wrote it: using the trigger uses the target with it, and
// the target is never offered.
export type Moves = { turn?: [number, number][]; axis?: number[]; slide?: { way: number[]; keys: [number, number][] } }
export type State = { clip: string; word: string }
export type Interactive = {
  kind: string
  interaction: string
  at: number[]
  reach: number
  start: string
  states: Record<string, State>
  next: Record<string, string>
  clips: Record<string, { seconds: number }>
  bones: Record<string, { pivot: number[]; clips: Record<string, Moves> }>
}
export type Interactions = { things: Record<string, Interactive> }
export type Held = { state: string; t: number }
// each trigger's targets
export type Links = Record<string, string[]>
// where a bone stands against rest: `turn` radians round up through `pivot` (round `axis` where it has one), then
// `slide` metres
export type Pose = { pivot: number[]; turn: number; axis?: number[]; slide: number[] }

// keys [[seconds, value]] at t, linear between two, the first's value before them and the last's after
export function sample(keys: [number, number][], t: number): number {
  if (t <= keys[0][0]) return keys[0][1]
  for (let k = 1; k < keys.length; k++) {
    const [t1, v1] = keys[k]
    if (t <= t1) {
      const [t0, v0] = keys[k - 1]
      return t1 === t0 ? v1 : v0 + ((v1 - v0) * (t - t0)) / (t1 - t0)
    }
  }
  return keys[keys.length - 1][1]
}

// each bone of the thing where its state's clip has it t seconds in (a bone that clip doesn't move stands at rest)
export function poseOf(thing: Interactive, held: Held): Record<string, Pose> {
  const clip = thing.states[held.state].clip
  const out: Record<string, Pose> = {}
  for (const [node, bone] of Object.entries(thing.bones)) {
    const m = bone.clips[clip]
    const turn = m?.turn ? (sample(m.turn, held.t) * Math.PI) / 180 : 0
    const along = m?.slide ? sample(m.slide.keys, held.t) : 0
    const way = m?.slide?.way ?? [0, 0, 0]
    out[node] = { pivot: bone.pivot, turn, slide: [way[0] * along, way[1] * along, way[2] * along] }
    if (m?.axis) out[node].axis = m.axis
  }
  return out
}

// the thing as it stands once placed: its start state, its clip run to its end
export const placed = (thing: Interactive): Held => ({ state: thing.start, t: thing.clips[thing.states[thing.start].clip].seconds })

// how far apart two poses of a thing stand: each bone's turn in radians and its slide in metres, squared and summed
function apart(a: Record<string, Pose>, b: Record<string, Pose>): number {
  let d = 0
  for (const node of Object.keys(a)) {
    const p = a[node], q = b[node]
    d += (p.turn - q.turn) ** 2 + (p.slide[0] - q.slide[0]) ** 2 + (p.slide[1] - q.slide[1]) ** 2 + (p.slide[2] - q.slide[2]) ** 2
  }
  return d
}

// how many moments a second of a clip is looked at for the one nearest a pose
export const LOOKS = 120

// the thing used: it goes to its next state, that state's clip starting at the moment it stands nearest where the thing
// stands now, so a thing used again mid-way turns back from where it is, never jumping
export function used(thing: Interactive, held: Held): Held {
  const state = thing.next[held.state]
  const seconds = thing.clips[thing.states[state].clip].seconds
  const now = poseOf(thing, held)
  let best = 0, least = Infinity
  const n = Math.max(1, Math.ceil(seconds * LOOKS))
  for (let k = 0; k <= n; k++) {
    const t = (seconds * k) / n
    const d = apart(now, poseOf(thing, { state, t }))
    if (d < least - 1e-12) { least = d; best = t }
  }
  return { state, t: best }
}

// the place's links, from its nav file's places: each trigger's targets, in the file's order
export function linksOf(places: { data?: Record<string, any> }[]): Links {
  const links: Links = {}
  for (const p of places) if (p.data?.world3d_trigger) (links[p.data.world3d_trigger] ??= []).push(p.data.world3d_target)
  return links
}

// the thing a body standing at `pos` and facing `yaw` (looking along [sin yaw, cos yaw] on the ground, x and z) is
// offered: of those whose `at` is within their reach on the ground and not behind it, the one most square in front;
// never a target of the `links`
export function offered(things: Record<string, Interactive>, links: Links, pos: number[], yaw: number): string | undefined {
  const fx = Math.sin(yaw), fz = Math.cos(yaw)
  const targets = new Set(Object.values(links).flat())
  let best: string | undefined, most = -Infinity
  for (const [name, thing] of Object.entries(things)) {
    if (targets.has(name)) continue
    const dx = thing.at[0] - pos[0], dz = thing.at[2] - pos[2]
    const d = Math.hypot(dx, dz)
    if (d > thing.reach) continue
    const square = d < 1e-6 ? 1 : (dx * fx + dz * fz) / d
    if (square < 0) continue
    if (square > most) { most = square; best = name }
  }
  return best
}
