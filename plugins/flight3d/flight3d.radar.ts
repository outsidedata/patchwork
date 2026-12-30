// flight3d's radar and what hears it, a video game's, one system for everything that has either: a plane, a missile, a truck, or
// nothing at all. A radar is a beam, a narrow cone fixed to the thing that carries it, so it turns, tilts and rolls with it.
// What makes one radar another is its numbers and nothing else.
//
// ONE TOUCH, TWO RESULTS. The step a beam touches a thing in the air (`thingsIn`: a plane, or a weapon let go), with no land
// between them, `run` works out both ends of it:
//   seen    the echo came back: the radar has a `Hit`. It does when the thing is within `reach` times the fourth root of its
//           size on radar, and moves at `notch` m/s or more along the line between them (THE NOTCH, below).
//   heard   the beam got there: a thing with a receiver has a guess at where the radar is (THE RECEIVER, below). It does
//           within `reach` times the receiver's `hears`, whatever its size, so a radar is heard before it sees.
// Nothing looks for a radar, and nothing is checked twice.
//
// THE SIZE of a thing on radar, its radar cross-section, is `flight3d.rcs.json`'s `items`, by the item it is drawn from,
// against the Hornet's 1, and `default` for one not in it; a weapon's own `size` is used in place of its item's. That is times the
// file's `aspect`, by the side of itself the thing shows the radar: `nose`, `side` and `tail`, and the straight line between two
// of them at an angle between. Set for play.
//
// THE NOTCH. A radar tells a thing from the land behind it by how fast it comes or goes. `notch` is m/s: a thing whose own
// speed along the line to the radar is under it gives no echo the radar keeps, so a plane that flies across the beam is lost
// for as long as it does, and a thing that hangs in the air is never seen. A receiver hears the beam all the same.
//
// THE NUMBERS are `world.flight3d.radars`, by name, each a `Radar`: a `Beam`, `reach`, m, how far it sees, null for no limit,
// `notch`, m/s, and `kind`, what a receiver that hears it says it is: `air`, `ground` or `missile`.
//
// A `Beam`'s numbers:
//   covers    degrees the beam goes across, half either side of the nose, up to 360.
//   sweep     how it goes: `scan`, from side to side; `spin`, always the same way, which at 360 is round and round.
//   seconds   s, one pass across what it covers.
//   cone      degrees across the beam itself.
//   rows      how many rows it steps through, one a pass, each a `cone` over the last, the middle of them along the nose.
//   sight     m between two checks of the land on the straight line to a thing.
// Time is counted in passes: the seconds it has been on over `seconds`.
//
// THE STATE is a `RadarState`, the field `radar` of the row that carries it, null for a row with none:
//   type   which numbers it runs on.
//   on     whether it sends its beam out. Off, it touches nothing, nothing hears it, and what it had is let go as it would be.
//   age    s since it was made, on or off.
//   hits   what its beam has touched, a `Hit` a thing. One is `live` until the beam has been back where it was and not found
//          the thing, and is kept one pass more, so a lock (`lockOn`) is not lost to one that moved a little.
// `run` is one step of any of them, called by the rule of the row that carries it: a missile's (`flight3d.weapon.ts`), a
// plane's (a game's own, or `flight3d`'s) and a radar's in the scene (`radarSet`, below).
//
// THE RECEIVER is a `Receiver`, by its name in `world.flight3d.receivers`: a plane's RWR and an anti-radar missile's are the same
// thing on different numbers. Its state is the field `rwr` of the row that carries it, `{ type, heard }`, null for none.
//   hears    how far it hears a radar, times that radar's `reach`.
//   off      degrees, the most a guess is off to the side at the edge of that.
//   depth    the share of the distance, the most a guess is out by at the edge.
//   keep     how many guesses it keeps of a radar, by the radar's `kind`: few for one that moves.
//   forget   s after it last heard a radar that it lets it go, null for never.
// `heard` is one `Heard` a radar, told apart by the `id` of the row that carries it and its `kind`, its fingerprint. Each pass of a beam that
// touches the receiver adds one guess, a place. Where the radar truly is is used there, once, to roll the guess wrong
// by as much as the signal is weak, and is never handed on. `at`, where the receiver believes the radar is, is the middle of
// its guesses, each counting by how strong it was. It is always somewhere, heard this moment or not. `left` is the seconds
// until that beam should have been back, above 0 while the radar is still on it, and `age` the seconds since it was heard.
// `hear`, called each step by the rule of the row, counts both.
//
// A SEEKER is a heat seeker, a `Seeker` by its name in `world.flight3d.seekers`: a `Beam` that sends nothing out, so no receiver
// hears it. It sees a thing by its heat, within `reach` times the square root of it, and `sees` is the share of that heat it
// gets from the thing's `nose`, `side` and `tail`. Its state is a `RadarState`, and `seek` is one step of it. A `Hit` of a
// seeker's has in `size` how hot the thing looked from there, its heat over the square of the distance.
//
// THE HEAT of a thing is `flight3d.heat.json`'s, set for play. A plane's is its engine type's in `engines` (the type is
// `flight3d.engines.json`'s), a list of stops `[throttle, heat]` read at its throttle, times the share of its engines it
// still has. A weapon's is its own `heat`, or its item's in `items`, and `default` for one not there.
//
// A JAMMER is a `Jammer` by its name in `world.flight3d.jammers`, and its state the field `jammer` of the row that carries it,
// `{ type, on, age }`. While it is on, a radar sees the thing that carries it, and every thing within `shields` metres of
// that, at `cuts` of its reach, so it sees them only from that much nearer. And it is loud: every receiver within `heard`
// metres of it, with no land between, checked every `sight` metres, has one guess at it each `every` seconds, of the kind
// `jammer`. `jam` is one step of it, called by the rule of the row.
//
// A RADAR IN THE SCENE is a row of its own, put anywhere by an actor and mounted on nothing. A game's kind hands out this
// file's rule, `export { radarSet as <kind> } from '#plugins/flight3d/flight3d.radar.ts'`, and its row holds `radar` and:
//   name   what a thing that listens to it names it by.
//   pos    where it is, and `rot`, the way its nose points.
//   over   m over the land under it, which writes its height each step; null leaves its `pos` as it is.
// Its act `power(on)` switches its beam on and off.
import type { Kind, Row, W } from '#engine/engine.ts'
import rcs from './flight3d.rcs.json' with { type: 'json' }
import heat from './flight3d.heat.json' with { type: 'json' }
import engines from './flight3d.engines.json' with { type: 'json' }
import * as math from '#plugins/math/math.sim.ts'
import { groundOf, impact, rotate, unrotate, type Flight, type Plane, type Quat, type Vec3 } from './flight3d.sim.ts'

export type Beam = { covers: number; sweep: 'scan' | 'spin'; seconds: number; cone: number; rows: number; sight: number }
export type Radar = Beam & { reach: number | null; notch: number; kind: 'air' | 'ground' | 'missile' }
/** A share for each side of itself a thing shows. */
export type Sides = { nose: number; side: number; tail: number }
export type Seeker = Beam & { reach: number; sees: Sides }
export type Jammer = { cuts: number; shields: number; heard: number; every: number; sight: number }
export type JammerState = { type: string; on: boolean; age: number }
/** A touch of a beam on a thing that it saw: its row's `id`, where it was and how it moved, the passes the beam had made then and will
 *  have made when it is back there, and `size`: to a radar its size on radar from there, to a seeker how hot it looked. */
export type Hit = { id: number; pos: Vec3; vel: Vec3; at: number; until: number; size: number }
export type RadarState = { type: string; on: boolean; age: number; hits: Hit[] }
export type Receiver = { hears: number; off: number; depth: number; keep: Record<Heard['kind'], number>; forget: number | null }
export type Heard = { id: number; kind: Radar['kind'] | 'jammer'; guesses: { pos: Vec3; strength: number }[]; at: Vec3; pass: number; left: number; age: number }
export type ReceiverState = { type: string; heard: Heard[] }
/** What a step of a radar or a weapon is taken in: the scene's numbers, its land, all that is in the air, and its dice. */
export type Sky = { f: Flight; height: Height; things: Row[]; die: () => number }
/** What a missile is locked to: a thing's row `id`, where it was, how it moved and its size on radar when a radar last touched
 *  it, and how long ago that was, s. */
export type Lock = { id: number; pos: Vec3; vel: Vec3; age: number; size: number }
export type Height = (x: number, z: number) => number
/** Everywhere the beam pointed over some time, the newest first: the passes made by then, and the way in its carrier's frame. */
export type Swept = { t: number; way: Vec3 }[]

const DEG = 180 / Math.PI

/** Where the beam points after `t` passes, radians: `side`, right of the nose, and `rise`, over it. */
export function pointed(b: Beam, t: number) {
  const pass = Math.floor(t), way = t - pass, across = b.sweep === 'scan' && pass % 2 ? 1 - way : way
  return { side: ((across - 0.5) * b.covers) / DEG, rise: ((pass % b.rows - (b.rows - 1) / 2) * b.cone) / DEG }
}
/** The passes the beam will have made when it is next on the row and at the angle it was at after `t`. */
export function back(b: Beam, t: number) {
  const pass = Math.floor(t), way = t - pass, next = pass + b.rows
  return next + (b.sweep === 'scan' && b.rows % 2 ? 1 - way : way)
}
/** The way the beam points, in its carrier's own frame. */
export const wayOf = ({ side, rise }: { side: number; rise: number }): Vec3 =>
  [math.sin(side) * math.cos(rise), math.sin(rise), -math.cos(side) * math.cos(rise)]

/** Everywhere the beam pointed on its way from `from` passes to `to`. */
export function swept(b: Beam, from: number, to: number): Swept {
  const steps = Math.ceil(((to - from) * b.covers) / (b.cone / 4))
  return Array.from({ length: steps }, (_, i) => to - ((to - from) * i) / steps).map(t => ({ t, way: wayOf(pointed(b, t)) }))
}
/** The passes the beam had made when it touched a thing at `at`, carried by one at `pos` turned as `rot`; undefined when
 *  it did not, or the land stands between them. */
export function touched(b: Beam, beam: Swept, height: Height, pos: Vec3, rot: Quat, at: Vec3): number | undefined {
  const off = at.map((v, i) => v - pos[i]), far = math.hypot(off[0], off[1], off[2]), way = unrotate(rot, off)
  if (!far) return undefined // itself
  const inside = math.cos(b.cone / 2 / DEG)
  const touch = beam.find(({ way: w }) => (w[0] * way[0] + w[1] * way[1] + w[2] * way[2]) / far >= inside)
  return touch && !impact(height, pos, at, b.sight) ? touch.t : undefined
}
/** Whether a radar can find `p` at all: it is in the air and has not crashed. */
export const airborne = (f: Flight, p: Plane, height: Height) =>
  !p.crashed && p.pos[1] > height(p.pos[0], p.pos[2]) + (f.planes[p.type]?.gear.stand ?? 0)
const isWeapon = (f: Flight, row: Row) => !!f.weapons?.kinds.includes(row.kind)
/** Whether a beam can touch `row` at all: a weapon that has not burst, or a plane in the air. */
export const flying = (f: Flight, row: Row, height: Height) => isWeapon(f, row) ? !row.data.burst : airborne(f, row.data as Plane, height)
// The item a plane or a helicopter is drawn from.
const modelOf = (f: Flight, type: string) => (f.planes[type] ?? f.helicopters?.[type])?.look.model
/** The share of `sides` a thing at `pos` turned as `rot` shows to one at `from`, by the angle from its nose round to its tail. */
export function shown(sides: Sides, pos: Vec3, rot: Quat, from: Vec3): number {
  const nose = rotate(rot, [0, 0, -1]), way = from.map((v, i) => v - pos[i]), far = math.hypot(way[0], way[1], way[2])
  if (!far) return sides.side
  const off = math.acos(Math.max(-1, Math.min(1, (nose[0] * way[0] + nose[1] * way[1] + nose[2] * way[2]) / far))) / (Math.PI / 2)
  return off < 1 ? sides.nose + (sides.side - sides.nose) * off : sides.side + (sides.tail - sides.side) * (off - 1)
}
/** The size of `row` on radar as a radar at `from` has it, against the Hornet's 1 from behind. */
export function rcsOf(f: Flight, row: Row, from: Vec3): number {
  const { type, pos, rot } = row.data, weapon = isWeapon(f, row) ? f.weapons!.types[type] : undefined
  const size = weapon?.size ?? (rcs.items as Record<string, number>)[(weapon ? weapon.item : modelOf(f, type)) ?? ''] ?? rcs.default
  return size * shown(rcs.aspect, pos, rot, from)
}
/** How hot `row` is: a weapon's own heat or its item's, a plane's engines' at its throttle, by those it still has. */
export function heatOf(f: Flight, row: Row): number {
  const { type } = row.data
  if (isWeapon(f, row)) { const weapon = f.weapons!.types[type]; return weapon.heat ?? (heat.items as Record<string, number>)[weapon.item ?? ''] ?? heat.default }
  const engine = (engines.planes as Record<string, string>)[modelOf(f, type) ?? ''] ?? engines.default
  if (!Object.hasOwn(heat.engines, engine)) throw new Error(`flight3d.heat.json has no engine ${engine}: its engines are ${Object.keys(heat.engines).join(', ')}`)
  const stops = (heat.engines as Record<string, number[][]>)[engine], { throttle, broken } = row.data as Plane, all = f.planes[type]?.engines ?? []
  const next = stops.findIndex(s => s[0] >= throttle), i = next < 0 ? stops.length - 1 : Math.max(1, next), [t0, h0] = stops[i - 1], [t1, h1] = stops[i]
  const at = h0 + (h1 - h0) * Math.max(0, Math.min(1, (throttle - t0) / (t1 - t0)))
  return all.length ? (at * all.filter(e => !broken.includes(e.name)).length) / all.length : at
}
/** The rows a beam may touch: the planes, of the kinds `world.flight3d.sources` lists, and the weapons. */
export const thingsIn = (w: W): Row[] => {
  const f = w.world.flight3d as Flight
  return [...(f.sources ?? []), ...(f.weapons?.kinds ?? [])].flatMap(kind => w.all(kind))
}
export const skyOf = (w: W): Sky => ({ f: w.world.flight3d as Flight, height: groundOf(w) ?? (() => -Infinity), things: thingsIn(w), die: () => w.die() })

/** The numbers of radar `type` of this world, refused naming the ones there are. */
export function radarOf(f: Flight, type: string): Radar {
  const types = f.radars ?? {}
  if (!Object.hasOwn(types, type)) throw new Error(`world.flight3d.radars has no ${type}: its radars are ${Object.keys(types).join(', ') || 'none'}`)
  return types[type]
}
/** The numbers of seeker `type` of this world, refused naming the ones there are. */
export function seekerOf(f: Flight, type: string): Seeker {
  const types = f.seekers ?? {}
  if (!Object.hasOwn(types, type)) throw new Error(`world.flight3d.seekers has no ${type}: its seekers are ${Object.keys(types).join(', ') || 'none'}`)
  return types[type]
}
/** The numbers of jammer `type` of this world, refused naming the ones there are. */
export function jammerOf(f: Flight, type: string): Jammer {
  const types = f.jammers ?? {}
  if (!Object.hasOwn(types, type)) throw new Error(`world.flight3d.jammers has no ${type}: its jammers are ${Object.keys(types).join(', ') || 'none'}`)
  return types[type]
}
/** The numbers of receiver `type` of this world, refused naming the ones there are. */
export function receiverOf(f: Flight, type: string): Receiver {
  const types = f.receivers ?? {}
  if (!Object.hasOwn(types, type)) throw new Error(`world.flight3d.receivers has no ${type}: its receivers are ${Object.keys(types).join(', ') || 'none'}`)
  return types[type]
}
// A guess, from `here`, at a thing that is at `there`: off to a side by up to `off` radians and nearer or farther by up to `depth`
// of the way.
function guessed(here: Vec3, there: Vec3, off: number, depth: number, die: () => number): Vec3 {
  const way = there.map((v, i) => v - here[i]), far = math.hypot(way[0], way[1], way[2]), [x, y, z] = way.map(v => v / far)
  const flat = math.hypot(x, z), side: Vec3 = flat > 1e-6 ? [-z / flat, 0, x / flat] : [1, 0, 0]
  const up = [y * side[2] - z * side[1], z * side[0] - x * side[2], x * side[1] - y * side[0]]
  const round = die() * 2 * Math.PI, wide = off * Math.sqrt(die()), out = far * (1 + depth * (2 * die() - 1))
  const c = math.cos(wide), s = math.sin(wide), a = s * math.cos(round), b = s * math.sin(round)
  return [x, y, z].map((v, i) => here[i] + out * (v * c + side[i] * a + up[i] * b))
}
// One guess more on the list of the radar `id`, from a beam that got to `here` with `share` of the way to the edge of hearing.
function listen(rwr: ReceiverState, r: Receiver, { id, kind, pass, left }: Pick<Heard, 'id' | 'kind' | 'pass' | 'left'>, here: Vec3, there: Vec3, share: number, die: () => number) {
  const was = rwr.heard.find(h => h.id === id && h.kind === kind)
  if (was?.pass === pass) return
  const guess = { pos: guessed(here, there, (r.off * share) / DEG, r.depth * share, die), strength: 1 / (share * share) }
  const guesses = [...(was?.guesses ?? []), guess].slice(-r.keep[kind]), all = guesses.reduce((sum, g) => sum + g.strength, 0)
  const at = [0, 1, 2].map(i => guesses.reduce((sum, g) => sum + g.pos[i] * g.strength, 0) / all)
  rwr.heard = [...rwr.heard.filter(h => h !== was), { id, kind, guesses, at, pass, left, age: 0 }]
}
/** A receiver one step on: what it has not heard for `forget` seconds let go. */
export function hear(rwr: ReceiverState, f: Flight, dt: number) {
  const { forget } = receiverOf(f, rwr.type)
  rwr.heard = rwr.heard.map(h => ({ ...h, left: Math.max(0, h.left - dt), age: h.age + dt })).filter(h => forget === null || h.age < forget)
}

// What the beam had, less what it has been back to and not found, and with what it touched this step.
const kept = (hits: Hit[], now: number, fresh: Hit[]) => [...hits.filter(h => now < h.until + 1 && !fresh.some(n => n.id === h.id)), ...fresh]
// The jammers that are on in `sky`, each where it is.
const jamming = ({ f, height, things }: Sky) =>
  things.filter(row => row.data.jammer?.on && flying(f, row, height)).map(row => ({ pos: row.data.pos as Vec3, ...jammerOf(f, row.data.jammer.type) }))
// The share of a radar's reach left at `at`: the least `cuts` of the jammers that shield it.
const cutAt = (jams: ReturnType<typeof jamming>, at: Vec3) =>
  jams.reduce((cut, j) => (math.hypot(j.pos[0] - at[0], j.pos[1] - at[1], j.pos[2] - at[2]) <= j.shields ? Math.min(cut, j.cuts) : cut), 1)

/** One step of a radar, carried by row `id` at `pos` turned as `rot`: what it sees of the sky, and what hears it there. */
export function run(id: number, radar: RadarState, sky: Sky, dt: number, pos: Vec3, rot: Quat) {
  const { f, height, things, die } = sky, r = radarOf(f, radar.type), reach = r.reach ?? Infinity, was = radar.age / r.seconds
  radar.age += dt
  const now = radar.age / r.seconds, fresh: Hit[] = []
  if (radar.on) {
    const beam = swept(r, was, now), jams = jamming(sky)
    for (const row of things) {
      if (row.id === id) continue
      const p = row.data as { pos: Vec3; vel: Vec3; rwr?: ReceiverState | null }, off = p.pos.map((v, i) => v - pos[i]), far = math.hypot(off[0], off[1], off[2])
      const receiver = p.rwr && receiverOf(f, p.rwr.type), size = rcsOf(f, row, pos)
      const closing = Math.abs(p.vel[0] * off[0] + p.vel[1] * off[1] + p.vel[2] * off[2]) / far
      const seen = closing >= r.notch && far <= reach * cutAt(jams, p.pos) * Math.sqrt(Math.sqrt(size)), heard = receiver && far <= reach * receiver.hears
      if ((!seen && !heard) || !flying(f, row, height)) continue
      const at = touched(r, beam, height, pos, rot, p.pos)
      if (at === undefined) continue
      if (seen) fresh.push({ id: row.id, pos: [...p.pos], vel: [...p.vel], at, until: back(r, at), size })
      if (heard) listen(p.rwr!, receiver, { id, kind: r.kind, pass: Math.floor(at), left: (back(r, at) + 1 - now) * r.seconds }, p.pos, pos, Math.max(far / (reach * receiver.hears), 1e-3), die)
    }
  }
  radar.hits = kept(radar.hits, now, fresh)
}
/** One step of a seeker, carried by row `id` at `pos` turned as `rot`: what it sees of the sky by its heat. Nothing hears it. */
export function seek(id: number, seeker: RadarState, { f, height, things }: Sky, dt: number, pos: Vec3, rot: Quat) {
  const s = seekerOf(f, seeker.type), was = seeker.age / s.seconds
  seeker.age += dt
  const now = seeker.age / s.seconds, beam = swept(s, was, now), fresh: Hit[] = []
  for (const row of things) {
    if (row.id === id || !flying(f, row, height)) continue
    const p = row.data as { pos: Vec3; vel: Vec3; rot: Quat }, far = math.hypot(p.pos[0] - pos[0], p.pos[1] - pos[1], p.pos[2] - pos[2])
    const hot = heatOf(f, row) * shown(s.sees, p.pos, p.rot, pos)
    if (!(far <= s.reach * Math.sqrt(hot))) continue
    const at = touched(s, beam, height, pos, rot, p.pos)
    if (at !== undefined) fresh.push({ id: row.id, pos: [...p.pos], vel: [...p.vel], at, until: back(s, at), size: hot / (far * far) })
  }
  seeker.hits = kept(seeker.hits, now, fresh)
}
/** One step of a jammer, carried by row `id` at `pos`: while it is on, what hears it. What it does to a radar is `run`'s. */
export function jam(id: number, jammer: JammerState, { f, height, things, die }: Sky, dt: number, pos: Vec3) {
  if (!jammer.on) return
  const j = jammerOf(f, jammer.type)
  jammer.age += dt
  for (const row of things) {
    const p = row.data as { pos: Vec3; rwr?: ReceiverState | null }
    if (row.id === id || !p.rwr) continue
    const far = math.hypot(p.pos[0] - pos[0], p.pos[1] - pos[1], p.pos[2] - pos[2])
    if (far > j.heard || !flying(f, row, height) || impact(height, pos, p.pos, j.sight)) continue
    listen(p.rwr, receiverOf(f, p.rwr.type), { id, kind: 'jammer', pass: Math.floor(jammer.age / j.every), left: j.every }, p.pos, pos, Math.max(far / j.heard, 1e-3), die)
  }
}
/** `run` for a row that carries a radar, in its world's sky. */
export const runIn = (w: W, me: Row, dt: number) => run(me.id, me.data.radar, skyOf(w), dt, me.data.pos, me.data.rot)
/** `jam` for a row that carries a jammer, in its world's sky. */
export const jamIn = (w: W, me: Row, dt: number) => jam(me.id, me.data.jammer, skyOf(w), dt, me.data.pos)

/** The passes a radar's beam has made, or a seeker's, handed its numbers as `b`. */
export const passesOf = (f: Flight, radar: RadarState, b: Beam = radarOf(f, radar.type)) => radar.age / b.seconds
/** What it sees now. */
export const live = (f: Flight, radar: RadarState, b: Beam = radarOf(f, radar.type)) => radar.hits.filter(h => passesOf(f, radar, b) < h.until)
/** What a missile is let go with to go after thing `id`, off the last touch of it, or undefined when it has none. */
export function lockOn(f: Flight, radar: RadarState, id: number): Lock | undefined {
  const h = radar.hits.find(h => h.id === id)
  return h && { id, pos: h.pos, vel: h.vel, age: (passesOf(f, radar) - h.at) * radarOf(f, radar.type).seconds, size: h.size }
}

export const radarSet: Kind = {
  tick(me, dt, w) {
    if (me.data.over !== null) me.data.pos[1] = (groundOf(w)?.(me.data.pos[0], me.data.pos[2]) ?? 0) + me.data.over
    runIn(w, me, dt)
  },
  acts: {
    power(me, _w, _seat, on: unknown) {
      me.data.radar.on = on === true
    },
  },
}
