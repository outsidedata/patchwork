// flight3d's weapons, a video game's: the bomb that falls, the rocket that is fired and the missile that steers. Each is a
// row of its own from the step a plane lets it go (`release`) or a thing on the ground fires it (`fire`), flown here by the
// five numbers of its flight sheet and, for a missile, what is in its nose: a radar, a heat seeker, or a receiver that hears
// radars. A bomb and a rocket have none and steer only along a route they are let go on. A flare and a chaff are weapons too.
//
// `world.flight3d.weapons` is `{ hold, kinds, types, breaks, ground }`:
//   hold    s, how long a weapon's row stays once it has burst, still and not drawn, so every page sees that it did.
//   kinds   the kinds whose rows are weapons, the first the one `release` makes. A game's kind hands out this file's rule,
//           `export { weapon } from '#plugins/flight3d/flight3d.weapon.ts'`, and its prefab is a row's fields (below).
//   breaks  how many systems a plane loses when a missile hits it.
//   ground  the kinds whose rows are ground units, each with an act `hit`, called when a missile hits one.
//   types   the weapons there are, by name, each:
//             item    the item of item3d's it is drawn from, or null for one with no body: nothing is drawn of it but what it
//                     `burns`, its burst is not played, and it gives its own `size` and `heat`.
//             size    its size on radar, in place of its item's (`flight3d.rcs.json`).
//             heat    how hot it is, in place of its item's (`flight3d.heat.json`).
//             burns   the effect of particle3d's it throws for as long as it flies, with the driver `throttle` at 1.
//             from    where it leaves the plane, m, in the plane's body frame.
//             tail    where its motor's flame leaves it, m, in its own body frame.
//             flight  its flight sheet, the library's (`<item>_flown`):
//               speed  m/s, what its motor takes it to; 0 for one with no motor.
//               boost  s, how long its motor burns; 0 for one with no motor.
//               slow   the share of its speed it loses each second while it coasts.
//               turn   degrees a second, the most a missile turns. A bomb and a rocket do not turn.
//               life   s, how long it flies before it bursts in the air.
//             radar   a missile's: which radar is in its nose, by its name in `world.flight3d.radars` (`flight3d.radar.ts`).
//             rwr     an anti-radar missile's, in place of a radar: which receiver, by its name in `world.flight3d.receivers`.
//             seeker  a heat missile's, in place of a radar: which seeker, by its name in `world.flight3d.seekers`.
//             near    a missile's: m, how close to its target it bursts, or, an anti-radar one's, to where it believes its target is,
//                     or, one with nothing in its nose, to the last point of its route.
//             gate    a radar missile's: m. Of all its radar has within this far of its target, it goes after the biggest.
//             arrive  m, how near a point of its route it comes before it goes on to the next. One let go on a route gives it.
//             blast   a missile's: m, how close to the middle of a ground unit it must burst to hit it. Left out, it hits none.
//
// A row holds `type`; `pos`, `rot` and `vel`, a plane's; `age`, s since it was let go, and since it burst once it has;
// `burst`, '' while it flies, then `ground` or `air`; and, a missile's, `target`, the id of the row it goes after, null
// until it has one; `by`, the id of the row that let it go, which it never goes after, nor anything else that row let go;
// `radar`, `seeker` or `rwr`, the state of what is in its nose, null once it has burst; and `route`, the points it has still to
// fly through, `[x, y, z]`, m, empty for none.
//
// THE MOTOR holds it on the way it points and brings its speed along its nose to `speed` by the end of `boost`.
// COASTING, a bomb from the start and a rocket once its motor is out, it falls by the scene's `gravity`, loses `slow` of
// its speed a second, and turns its nose along the way it goes.
// THE RADAR runs from the moment a missile is let go. One with no target takes the first thing its beam sees, a plane or a weapon, the nearest
// if it touches two at once, and from then on looks for no other. A touch says where the plane was and how it was moving
// then, and the missile turns toward where that puts the plane when it gets there. The touch lasts until the beam has been
// all the way round its rows and is back where it was. If the plane is not there then, out of the beam or behind a hill, the
// missile has lost it and flies on as a rocket does, until its beam touches that plane again.
// A missile let go with a `Lock`, what another radar had on its target, the plane's own or one in the scene, starts with that as its last touch. It holds
// it for as long as it takes to turn its nose there and send its beam round once, and then its own radar has the plane or
// it has lost it.
// THE GATE. Each step a radar missile looks at everything its radar has within `gate` metres of its target, and goes after the
// biggest of them from then on. So chaff let go beside a plane, bigger on radar than the plane, takes the missile, for as long
// as the chaff still moves fast enough to be seen (the radar's `notch`).
// A HEAT MISSILE has a seeker (`flight3d.radar.ts`). It takes no lock. Each step it goes after whatever looks hottest to its
// seeker, so a flare let go in its beam, hotter than the plane, takes it, and a plane that throttles back or turns its nose to
// it may be lost.
// A ROUTE is the points a weapon is let go to fly through, in order. While it has one it turns to the first, as far as its `turn`
// lets it, and what is in its nose is off: it sees nothing and nothing hears it. A point it comes within `arrive` of is taken
// off. With the last gone, what is in its nose comes on. One with nothing in its nose flies into the last point and bursts
// within `near` of it.
// AN ANTI-RADAR MISSILE sends nothing out. It is let go with what the plane's receiver has `Heard` of one radar, every guess, and
// flies to where that puts it. Its own receiver goes on adding guesses as the beam touches it, and the place moves with
// them; between touches it flies to the place it has. Let go with nothing, it takes the strongest radar it hears.
// THE END. Where its path meets the ground, checked every `sweep` metres, it bursts there. At the end of its `life` it
// bursts where it is, and a missile bursts within `near` of its target. A weapon that is
// reached so bursts too. The page's half plays the ground explosion, the air burst and the motor
// (`flight3d.weapon.page.ts`, `flight3d.particle3d.ts`).
// WHAT IT HITS. A plane a missile reaches loses `breaks` of its systems, the scene's `parts` and its own engines, rolled from those it
// still has: they go in its row's `broken`, and it flies without them (`damaged`, `flight3d.sim.ts`). A ground unit within `blast`
// of where a missile bursts is hit, and the missile explodes on it. There is no health. A bomb and a rocket hurt nothing.
import type { Kind, Row, W } from '#engine/engine.ts'
import * as math from '#plugins/math/math.sim.ts'
import { fromAttitude, impact, rotate, spinBy, unrotate, type Flight, type Plane, type Quat, type Vec3 } from './flight3d.sim.ts'
import { flying, hear, live, radarOf, run, seek, seekerOf, skyOf, type Heard, type Lock, type RadarState, type ReceiverState, type Sky } from './flight3d.radar.ts'

export type WeaponSheet = { speed: number; boost: number; slow: number; turn: number; life: number }
export type WeaponType = { item: string | null; size?: number; heat?: number; burns?: string; from: Vec3; tail: Vec3; flight: WeaponSheet; radar?: string; seeker?: string; rwr?: string; near?: number; gate?: number; arrive?: number; blast?: number }
export type Weapons = { hold: number; kinds: string[]; types: Record<string, WeaponType>; breaks: number; ground: string[] }
export type Weapon = { type: string; pos: Vec3; rot: Quat; vel: Vec3; age: number; burst: '' | 'ground' | 'air'; target: number | null; by: number | null; radar: RadarState | null; seeker: RadarState | null; rwr: ReceiverState | null; route: Vec3[] }

/** Weapon `type` of this world's catalogue, refused naming the weapons there are. */
export function weaponOf(f: Flight, type: string): WeaponType {
  const types = f.weapons?.types ?? {}
  if (!Object.hasOwn(types, type)) throw new Error(`world.flight3d.weapons has no ${type}: its weapons are ${Object.keys(types).join(', ') || 'none'}`)
  const t = types[type]
  if (t.item === null && (t.size === undefined || t.heat === undefined)) throw new Error(`world.flight3d.weapons.types.${type} has no item, and has not both a size and a heat of its own`)
  if (t.radar && t.gate === undefined) throw new Error(`world.flight3d.weapons.types.${type} has a radar and no gate`)
  return t
}
/** Whether its motor is burning. */
export const motoring = (p: Weapon, f: Flight) => !p.burst && p.age < weaponOf(f, p.type).flight.boost

// Where a lock's plane is by now, had it flown straight on.
const nowAt = (lock: Lock): Vec3 => lock.pos.map((v, i) => v + lock.vel[i] * lock.age)
// The fields of a missile at `at` turned as `rot` that starts on `lock`.
function lockedOn(f: Flight, type: string, lock: Lock, at: Vec3, rot: Quat): Pick<Weapon, 'target' | 'radar'> {
  const { flight, radar } = weaponOf(f, type), { seconds, rows } = radarOf(f, radar!)
  const way = unrotate(rot, nowAt(lock).map((v, i) => v - at[i])), off = (math.atan2(math.hypot(way[0], way[1]), -way[2]) * 180) / Math.PI
  const hit = { id: lock.id, pos: lock.pos, vel: lock.vel, at: -lock.age / seconds, until: off / flight.turn / seconds + rows + 1, size: lock.size }
  return { target: lock.id, radar: { type: radar!, on: true, age: 0, hits: [hit] } }
}

/** Weapon `type` let go by the row `by`, a plane: a row of its own under it, pointed as it is and moving as it does, a missile on
 *  the `lock` it is given and an anti-radar one on what is `heard`, and any of them to fly through the points of `route` first,
 *  a radar missile with its lock's target and nothing else of the lock. A crashed plane lets go of nothing. */
export function release(w: W, by: Row, type: string, { lock, heard, route }: { lock?: Lock; heard?: Heard; route?: Vec3[] } = {}) {
  const f = w.world.flight3d as Flight, { from, radar, rwr } = weaponOf(f, type), plane = by.data as Plane
  if (plane.crashed) return
  const at = rotate(plane.rot, from).map((v, i) => v + plane.pos[i])
  return w.spawn(f.weapons!.kinds[0], {
    type, pos: at, rot: [...plane.rot], vel: [...plane.vel], by: by.id, ...(radar && lock && (route ? { target: lock.id } : lockedOn(f, type, lock, at, plane.rot))),
    ...(route && { route: route.map(point => [...point]) }),
    ...(rwr && heard && { target: heard.id, rwr: { type: rwr, heard: [structuredClone(heard)] } }),
  })
}

/** Weapon `type` fired from the ground by the row `by` on `lock`: at rest at `pos`, its nose at the thing. */
export function fire(w: W, by: Row, type: string, pos: Vec3, lock: Lock): Row {
  const f = w.world.flight3d as Flight, { radar } = weaponOf(f, type), [x, y, z] = nowAt(lock).map((v, i) => v - pos[i])
  const rot = fromAttitude(math.atan2(x, -z), math.atan2(y, math.hypot(x, z)))
  return w.spawn(f.weapons!.kinds[0], { type, pos: [...pos], rot, vel: [0, 0, 0], by: by.id, ...(radar && lockedOn(f, type, lock, pos, rot)) })
}

// `rot` with its nose brought toward `way`, the short way, by `most` radians at the most.
function along(rot: Quat, way: Vec3, most = Infinity): Quat {
  const far = math.hypot(way[0], way[1], way[2])
  const [x, y, z] = rotate(rot, [0, 0, -1]), [a, b, c] = way.map(v => v / far)
  const axis = [y * c - z * b, z * a - x * c, x * b - y * a], size = math.hypot(...axis)
  if (size < 1e-9) return x * a + y * b + z * c > 0 ? rot : spinBy(rot, [0, Math.min(most, Math.PI), 0], 1) // dead behind, either way round is as short
  const by = Math.min(most, math.atan2(size, x * a + y * b + z * c)) / size
  return spinBy(rot, unrotate(rot, axis.map(v => v * by)), 1)
}

// A missile's nose and its way turned toward `to`, as far as one step lets it.
function turn(p: Weapon, to: Vec3, flight: WeaponSheet, dt: number) {
  p.rot = along(p.rot, to.map((v, i) => v - p.pos[i]), (flight.turn * Math.PI * dt) / 180)
  p.vel = rotate(p.rot, [0, 0, -math.hypot(p.vel[0], p.vel[1], p.vel[2])])
}
// A missile's radar run one step, and it turned toward where the last touch puts its target.
function steer(id: number, p: Weapon, { flight, radar, gate }: WeaponType, sky: Sky, dt: number) {
  p.radar ??= { type: radar!, on: true, age: 0, hits: [] }
  run(id, p.radar, { ...sky, things: sky.things.filter(q => q.id !== p.by) }, dt, p.pos, p.rot)
  const { seconds } = radarOf(sky.f, p.radar.type), now = p.radar.age / seconds, has = live(sky.f, p.radar)
  const far2 = (h: { pos: Vec3 }) => (h.pos[0] - p.pos[0]) ** 2 + (h.pos[1] - p.pos[1]) ** 2 + (h.pos[2] - p.pos[2]) ** 2
  p.target ??= has.filter(h => !ours(p, sky, h.id)).sort((a, b) => far2(a) - far2(b))[0]?.id ?? null
  const had = has.find(h => h.id === p.target)
  if (!had) return
  // where each is by now, had it flown straight on since the beam touched it
  const by = (h: { pos: Vec3; vel: Vec3; at: number }) => h.pos.map((v, i) => v + h.vel[i] * (now - h.at) * seconds), here = by(had)
  const near = (h: { pos: Vec3; vel: Vec3; at: number }) => math.hypot(...by(h).map((v, i) => v - here[i])) <= gate!
  const seen = has.filter(h => near(h) && !ours(p, sky, h.id)).reduce((big, h) => (h.size > big.size ? h : big), had)
  p.target = seen.id
  const { pos, vel, at } = seen, ahead = (now - at) * seconds + Math.sqrt(far2(seen)) / flight.speed
  turn(p, pos.map((v, i) => v + vel[i] * ahead), flight, dt)
}
// A heat missile's seeker run one step, and it turned toward where the last touch puts the hottest thing it has.
function track(id: number, p: Weapon, { flight, seeker }: WeaponType, sky: Sky, dt: number) {
  p.seeker ??= { type: seeker!, on: true, age: 0, hits: [] }
  const s = seekerOf(sky.f, p.seeker.type)
  seek(id, p.seeker, { ...sky, things: sky.things.filter(q => !ours(p, sky, q.id)) }, dt, p.pos, p.rot)
  const has = live(sky.f, p.seeker, s)
  if (!has.length) return
  const { id: hottest, pos, vel, at } = has.reduce((hot, h) => (h.size > hot.size ? h : hot))
  p.target = hottest
  const ahead = (p.seeker.age / s.seconds - at) * s.seconds + math.hypot(pos[0] - p.pos[0], pos[1] - p.pos[1], pos[2] - p.pos[2]) / flight.speed
  turn(p, pos.map((v, i) => v + vel[i] * ahead), flight, dt)
}
// A weapon on its route one step on: the points it has come to taken off, and it turned toward the first of the rest. `nosed`
// is whether it has something in its nose, and so does not fly into its last point.
function follow(p: Weapon, type: WeaponType, nosed: boolean, dt: number) {
  if (type.arrive === undefined) throw new Error(`world.flight3d.weapons.types.${p.type} has no arrive, and it was let go on a route`)
  if (!nosed && type.near === undefined) throw new Error(`world.flight3d.weapons.types.${p.type} has no near, and it was let go on a route with nothing in its nose`)
  const left = p.route.slice()
  while (left.length > (nosed ? 0 : 1) && math.hypot(left[0][0] - p.pos[0], left[0][1] - p.pos[1], left[0][2] - p.pos[2]) <= type.arrive) left.shift()
  p.route = left
  if (left.length) turn(p, left[0], type.flight, dt)
}
// An anti-radar missile's receiver one step on, and it turned toward where it believes its target is, which is handed back.
function home(p: Weapon, { flight, rwr }: WeaponType, sky: Sky, dt: number): Vec3 | undefined {
  p.rwr ??= { type: rwr!, heard: [] }
  hear(p.rwr, sky.f, dt)
  const strength = (h: Heard) => h.guesses.at(-1)!.strength
  p.target ??= p.rwr.heard.filter(h => !ours(p, sky, h.id)).sort((a, b) => strength(b) - strength(a))[0]?.id ?? null
  const at = p.rwr.heard.find(h => h.id === p.target)?.at
  if (at) turn(p, at, flight, dt)
  return at
}
// Whether row `id` is what let this weapon go, or another it let go.
const ours = (p: Weapon, sky: Sky, id: number) => p.by !== null && (id === p.by || sky.things.some(q => q.id === id && q.data.by === p.by))
// A weapon burst where it is.
function over(p: Weapon, burst: 'ground' | 'air') {
  Object.assign(p, { burst, vel: [0, 0, 0], radar: null, seeker: null, rwr: null, route: [], age: 0 })
}

// How close the path from `a` to `b` comes to `c`.
function closest(a: Vec3, b: Vec3, c: Vec3) {
  const way = b.map((v, i) => v - a[i]), long = way[0] * way[0] + way[1] * way[1] + way[2] * way[2]
  const k = long && Math.max(0, Math.min(1, ((c[0] - a[0]) * way[0] + (c[1] - a[1]) * way[1] + (c[2] - a[2]) * way[2]) / long))
  return math.hypot(a[0] + way[0] * k - c[0], a[1] + way[1] * k - c[1], a[2] + way[2] * k - c[2])
}

/** `breaks` more of its systems lost by a plane, rolled from those it still has. */
export function wound(p: Plane, f: Flight, die: () => number) {
  const left = [...Object.keys(f.parts), ...(f.planes[p.type]?.engines ?? []).map(e => e.name)].filter(name => !p.broken.includes(name))
  const lost = Array.from({ length: Math.min(f.weapons!.breaks, left.length) }, () => left.splice(Math.floor(die() * left.length), 1)[0])
  p.broken = [...p.broken, ...lost]
}

/** One step of a weapon, row `id`, in place, in `sky`. */
export function stepWeapon(p: Weapon, sky: Sky, dt: number, id = 0) {
  const { f, height, things } = sky, type = weaponOf(f, p.type), s = type.flight, left = s.boost - p.age
  const nosed = !!(type.radar || type.seeker || type.rwr), routed = !p.burst && p.route.length > 0
  if (routed) follow(p, type, nosed, dt)
  if (type.radar && !p.burst && !routed) steer(id, p, type, sky, dt)
  if (type.seeker && !p.burst && !routed) track(id, p, type, sky, dt)
  const believed = type.rwr && !p.burst && !routed ? home(p, type, sky, dt) : routed && !nosed ? p.route[0] : undefined
  p.age += dt
  if (p.burst) return
  if (left > 0) {
    const nose = rotate(p.rot, [0, 0, -1]), now = nose[0] * p.vel[0] + nose[1] * p.vel[1] + nose[2] * p.vel[2]
    const more = Math.max(0, s.speed - now) * Math.min(1, dt / left)
    p.vel = p.vel.map((v, i) => v + nose[i] * more)
  } else {
    const keep = math.pow(1 - s.slow, dt)
    p.vel = [p.vel[0] * keep, p.vel[1] * keep - f.gravity * dt, p.vel[2] * keep]
    const speed = math.hypot(p.vel[0], p.vel[1], p.vel[2])
    if (speed > f.air.calm) p.rot = along(p.rot, p.vel)
  }
  const was = p.pos
  p.pos = was.map((v, i) => v + p.vel[i] * dt)
  const hit = impact(height, was, p.pos, f.sweep)
  const target = (type.radar || type.seeker) && !routed ? things.find(q => q.id === p.target && flying(f, q, height)) : undefined
  const reached = target ? closest(was, p.pos, target.data.pos) <= type.near! : believed && closest(was, p.pos, believed) <= type.near!
  if (!hit && !reached && p.age < s.life) return
  if (hit) p.pos = hit
  over(p, hit ? 'ground' : 'air')
  if (hit || !reached || !target) return
  if (f.weapons!.kinds.includes(target.kind)) over(target.data as Weapon, 'air')
  else wound(target.data as Plane, f, sky.die)
}

export const weapon: Kind = {
  tick(me, dt, w) {
    const p = me.data as Weapon, sky = skyOf(w), { ground } = sky.f.weapons!, { blast } = weaponOf(sky.f, p.type), flew = !p.burst
    stepWeapon(p, sky, dt, me.id)
    if (flew && p.burst && blast) {
      for (const unit of ground.flatMap(kind => w.all(kind))) {
        const at = unit.data.pos as Vec3
        if (math.hypot(...at.map((v, i) => v - p.pos[i])) > blast) continue
        Object.assign(p, { burst: 'ground', pos: [...at] })
        w.call(unit, 'hit', -1)
      }
    }
    if (p.burst && p.age >= sky.f.weapons!.hold) w.end(me)
  },
}
