// flight3d's rocket: a body pushed along its nose by its engines, which stands on its tail and flies the way it points. A
// row whose `type` is in `world.flight3d.rockets` is one, and `step` (`flight3d.sim.ts`) flies it with `stepRocket`. It
// carries a plane's fields, and one of its own, `ignited`: false until a rule launches it (`launch`), and true from then on.
//
// THE ENGINES push it along its nose with `thrust` times the lever, once it is ignited, at every height. It leaves the
// ground when that is more than its weight. It burns no fuel: its `mass` is the same all the way up.
//
// STEERING is a cheat. No fin or engine turns it: the stick asks for a rate of turn, and it turns at it. Let go, it stops
// turning and holds where it points. +pitch, +roll and +yaw are a plane's, nose up, right wing down and nose right.
//
// FLYING THE WAY IT POINTS is a cheat too: whatever part of its speed goes across its nose dies away, by `grip` a second.
//
// THE GROUND. It meets it with whichever of its foot, its nose and its side is lowest. Closing faster than the scene's
// `landing.hard` it crashes. Slower, it stays there, still, and comes upright at `landing.settle`.
//
// An entry of `world.flight3d.rockets`:
//   mass          kg.
//   thrust        N, all its engines at full throttle.
//   throttleRate  lever travel a second while it is pushed.
//   radius        m, its body's. The air drags on a disc of it.
//   cd            its drag coefficient on that disc.
//   turn, roll    degrees a second full stick turns its nose, and rolls it.
//   answer        1/s, how quickly it comes to the turn asked.
//   grip          1/s, how quickly it comes to fly the way it points.
//   stand, tip    m from its middle, its `pos`, down to its foot and up to the end of its nose.
//   look          `{ model }`, the model it is drawn from, whose engine type `flight3d.engines.json` gives.
//   engines       as a plane's (`Engine`), each `rear` where its exhaust leaves it.
import * as math from '#plugins/math/math.sim.ts'
import { crashed, densityAt, impact, rotate, spinBy, unrotate, type Engine, type Flight, type Plane, type Quat, type Vec3 } from './flight3d.sim.ts'

export type Rocket = {
  mass: number; thrust: number; throttleRate: number; radius: number; cd: number
  turn: number; roll: number; answer: number; grip: number; stand: number; tip: number
  look: { model: string }; engines: Engine[]
}
/** The step's forces: `force`, world, N, the weight in it; and what it is made of, N. */
export type Burn = { force: Vec3; thrust: number; drag: number; weight: number }

const DEG = Math.PI / 180
const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x)

export const isRocket = (f: Flight, type: string) => !!f.rockets && Object.hasOwn(f.rockets, type)
/** Rocket `type` of this world's catalogue, refused naming the rockets there are. */
export function rocketOf(f: Flight, type: string): Rocket {
  const r = f.rockets?.[type]
  if (!r) throw new Error(`world.flight3d.rockets has no ${type}: its rockets are ${Object.keys(f.rockets ?? {}).join(', ') || 'none'}`)
  return r
}
/** The button: its engines lit, for the lever to work. */
export const launch = (p: Plane) => { if (!p.crashed) p.ignited = true }
/** How open its engines are, 0 to 1: the lever's, and 0 until it is ignited and once it has crashed. */
export const burning = (p: Plane) => (p.ignited && !p.crashed ? clamp(p.throttle, 0, 1) : 0)

/** What pushes the rocket this step, in air rising at `rise` m/s. */
export function burn(p: Plane, f: Flight, r: Rocket, rise = 0): Burn {
  const nose = rotate(p.rot, [0, 0, -1]), thrust = r.thrust * burning(p), weight = r.mass * f.gravity
  const air = [p.vel[0], p.vel[1] - rise, p.vel[2]], speed = math.hypot(air[0], air[1], air[2])
  const k = 0.5 * densityAt(f.air, p.pos[1]) * speed * Math.PI * r.radius * r.radius * r.cd
  const force = nose.map((v, i) => v * thrust - air[i] * k)
  force[1] -= weight
  return { force, thrust, drag: k * speed, weight }
}

// How far under its middle its lowest point is, its nose rising by `up` (1 straight up, -1 straight down).
const under = (r: Rocket, up: number) => Math.max(r.stand * up, -r.tip * up) + r.radius * Math.sqrt(Math.max(0, 1 - up * up))

// `rot` brought toward standing straight up, by at most `most` radians.
function upright(rot: Quat, most: number): Quat {
  const [x, y, z] = rotate(rot, [0, 0, -1]), across = math.hypot(x, z)
  if (across < 1e-9) return rot
  const by = Math.min(most, math.atan2(across, y)) / across
  return spinBy(rot, unrotate(rot, [-z * by, 0, x * by]), 1)
}

/** One step of a rocket, in place, over `ground` (undefined: nothing to stand on or hit), in air rising at `rise` m/s. */
export function stepRocket(p: Plane, f: Flight, dt: number, ground?: (x: number, z: number) => number, rise = 0): Burn {
  const r = rocketOf(f, p.type), b = burn(p, f, r, rise)
  if (p.crashed) return b
  p.throttle = clamp(p.throttle + clamp(p.throttling, -1, 1) * r.throttleRate * dt, 0, 1)
  const ask = [clamp(p.pitch, -1, 1) * r.turn, -clamp(p.yaw, -1, 1) * r.turn, -clamp(p.roll, -1, 1) * r.roll], answer = Math.min(1, r.answer * dt)
  const stood = p.rot, was = p.pos
  p.spin = p.spin.map((v, i) => v + (ask[i] * DEG - v) * answer)
  p.rot = spinBy(stood, p.spin, dt)
  const nose = rotate(p.rot, [0, 0, -1])
  const vel = p.vel.map((v, i) => v + (b.force[i] / r.mass) * dt)
  const along = vel[0] * nose[0] + vel[1] * nose[1] + vel[2] * nose[2], keep = math.exp(-r.grip * dt)
  p.vel = vel.map((v, i) => nose[i] * along + (v - nose[i] * along) * keep)
  p.pos = was.map((v, i) => v + p.vel[i] * dt)
  if (!ground) return b
  const reach = under(r, nose[1])
  const hit = impact((x, z) => ground(x, z) + reach, was, p.pos, f.sweep)
  if (!hit) return b
  const over = (at: Vec3, low: number) => at[1] - ground(at[0], at[2]) - low
  const closing = (over(was, under(r, rotate(stood, [0, 0, -1])[1])) - over(p.pos, reach)) / dt
  if (closing > f.landing!.hard) {
    p.pos = hit
    crashed(p)
    return b
  }
  p.vel = [0, 0, 0]
  p.spin = [0, 0, 0]
  p.rot = upright(stood, f.landing!.settle * dt)
  p.pos = [was[0], ground(was[0], was[2]) + under(r, rotate(p.rot, [0, 0, -1])[1]), was[2]]
  return b
}
