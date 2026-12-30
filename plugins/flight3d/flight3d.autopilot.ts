// flight3d's autopilot, for its planes. It flies a plane to an altitude, a heading and a speed, any of them, by its own stick and
// lever, inside its envelope. `stepPlane` (`flight3d.sim.ts`) flies each step on what it hands back; the row's own stick and
// `throttling` stay the pilot's and are never written.
//
//   goals      the row's `autopilot`: `altitude`, m; `heading`, degrees clockwise from north; `speed`, m/s. A speed works the
//              lever, an altitude the pitch, a heading the roll and the pull its turn takes, on top of the pilot's pitch when no
//              altitude is set. One left out is left alone. `route` is a list of points, `[x, y, z]`, m: while it has one, the
//              heading is the way to the first and the altitude that point's height, each step, and a point the plane comes
//              within `arrive` of, over the ground, is taken off the list. With the last gone the route is taken off the row,
//              and the plane holds the heading and the altitude it had.
//   envelope   `world.flight3d.planes.<plane>.autopilot`: `pitch`, `roll` and `throttle`, the most of each it uses, % of full input,
//              the pitch's also the most of straight up or down it climbs or dives at; `g`, its G limit; and `arrive`, m, how
//              near a point of a route it comes before it goes on to the next, which only a plane flown on a route needs.
//
// Each step it reads the G the plane is under and pulls by how far that is from the G it wants, never more than the limit, so it
// backs off as it gets there; it pushes no further from level flight's 1 G than it pulls. It banks to where a level turn takes the G
// there is, and a turn leaves the height half the lift there is to spare.
//
// Each thing it steers is steered at half the quickness of the one that moves it, from how fast the plane's own surface crosses
// its travel out to the height and the heading: half is what settles without swinging.
import * as math from '#plugins/math/math.sim.ts'
import { densityAt, rotate, thrustOf, type Aero, type Airframe, type Flight, type Plane, type Stick, type Vec3 } from './flight3d.sim.ts'

export type Goals = { altitude?: number; heading?: number; speed?: number; route?: Vec3[] }
/** The goals the nav ball's buttons hold. */
export type Held = 'altitude' | 'heading' | 'speed'
export type Envelope = { pitch: number; roll: number; throttle: number; g: number; arrive?: number }

const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x)

// What a plane has of each goal, as the autopilot reads it.
const HAS: Record<Held, (p: Plane) => number> = {
  altitude: p => p.pos[1],
  heading: p => (math.atan2(p.vel[0], -p.vel[2]) * 180) / Math.PI,
  speed: p => math.hypot(p.vel[0], p.vel[1], p.vel[2]),
}

/** `goals` with the heading and the altitude that take `p` to the first point of their route it has still to reach, and with
 *  no route once it has reached the last. */
export function routed(p: Plane, goals: Goals, e: Envelope): Goals {
  if (e.arrive === undefined) throw new Error(`world.flight3d.planes.${p.type}.autopilot has no arrive, and the plane is flown on a route`)
  const left = goals.route!.slice()
  while (left.length && math.hypot(left[0][0] - p.pos[0], left[0][2] - p.pos[2]) <= e.arrive) left.shift()
  const { route: _, ...held } = goals
  if (!left.length) return held
  return { ...held, route: left, heading: (math.atan2(left[0][0] - p.pos[0], -(left[0][2] - p.pos[2])) * 180) / Math.PI, altitude: left[0][1] }
}

/** A press of the nav ball's button for `goal`: what `p` has of it now is what it flies to, or, where one is set, it is taken off. */
export function press(p: Plane, goal: Held) {
  const goals = { ...p.autopilot }
  if (goals[goal] === undefined) goals[goal] = HAS[goal](p)
  else delete goals[goal]
  p.autopilot = goals
}

/** The stick and the lever's push that fly `p` to `goals` inside `e` for a step of `dt`, from its flight picture as it stands, `a`
 *  (`aero` over no time), on the airframe `t`. */
export function autopilot(p: Plane, goals: Goals, e: Envelope, a: Aero, f: Flight, t: Airframe, dt: number): Stick & { throttling: number } {
  const { pitch, roll, yaw, airbrake, throttling } = p, out = { pitch, roll, yaw, airbrake, throttling }
  if (a.speed < f.air.calm) return out // no air to fly on
  const g = f.gravity, v = a.speed, S = t.wingArea, chord = S / t.span

  if (goals.speed !== undefined) {
    const full = thrustOf(t, 1, densityAt(f.air, p.pos[1]), f.air.density, v) * t.running
    const lever = clamp((a.drag + (a.weight * p.vel[1]) / v + (t.throttleRate / 2) * t.mass * (goals.speed - v)) / full, 0, e.throttle / 100)
    out.throttling = clamp((lever - p.throttle) / (t.throttleRate * dt), -1, 1)
  }
  if (goals.altitude === undefined && goals.heading === undefined) return out

  const right = rotate(p.rot, [1, 0, 0]), up = rotate(p.rot, [0, 1, 0]), bank = math.atan2(-right[1], up[1]), level = math.cos(bank)
  const reads = (a.force[0] * up[0] + (a.force[1] + a.weight) * up[1] + a.force[2] * up[2]) / a.weight // the G it is under
  const cos = math.hypot(p.vel[0], p.vel[2]) / v // of the path's angle: the lift, G, that keeps it on it
  const quickPitch = t.elevatorRate / t.maxElevator, quickRoll = t.aileronRate / t.maxAileron // 1/s

  // The most it can pull and push, G: the limit, the wing short of its stall, and where the pitch's share of the elevator is spent
  // holding the nose round in a steady pull.
  const perAlpha = (a.qd * S * t.clAlpha) / a.weight, wing = perAlpha * (t.alphaStall - t.stallBlend)
  const elevator = t.cmDeltaE * t.maxElevator, share = (elevator * e.pitch) / 100, damp = (-t.cmQ * chord * g) / (2 * v * v)
  const rest = t.cm0 - t.cmAlpha * t.incidence + damp, perG = damp - t.cmAlpha / perAlpha
  const most = Math.min(e.g, wing, (rest + share) / perG), least = Math.max(2 - e.g, -wing, (rest - share) / perG)
  const half = (cos + most) / 2

  let lift = cos // what takes it to the altitude, G
  if (goals.altitude !== undefined) {
    const off = goals.altitude - p.pos[1], size = Math.abs(off)
    const room = off > 0 ? cos - Math.max(least, 0) : (goals.heading === undefined ? most * level : half) - cos // the G it levels off on
    const left = Math.max(size - (3 / quickPitch) * Math.abs(p.vel[1]), 0) // less what it covers while that G comes on
    const near = (quickPitch / 8) * size, stops = Math.sqrt(g * Math.max(room, 0) * left), steep = v * math.sin((e.pitch / 100) * (Math.PI / 2))
    const climb = Math.min(near, stops, steep)
    const slows = climb === steep || !climb ? 0 : climb === near ? quickPitch / 8 : climb / (2 * left) // how that climb falls with the height, 1/s
    lift += ((quickPitch / 4) * (Math.sign(off) * climb - p.vel[1]) - slows * p.vel[1]) / g
  }

  if (goals.heading !== undefined) {
    const d = (goals.heading * Math.PI) / 180 - math.atan2(p.vel[0], -p.vel[2]), off = math.atan2(math.sin(d), math.cos(d)), size = Math.abs(off)
    const fastest = (2 * v * t.clDeltaA * t.maxAileron * e.roll) / (-t.clP * t.span * 100) // rad/s the roll's share rolls it at
    const lean = Math.sign(off) * Math.min(
      math.acos(clamp(clamp(lift, cos, half) / most, 0, 1)), // the level turn at the G there is
      math.acos(math.exp((-size * v * fastest) / (2 * g))), // what it can roll back out of in half the turn left
      math.atan(((quickRoll / 4) * size * v) / g),
    )
    const twist = quickRoll * (clamp((quickRoll / 2) * (lean - bank), -fastest, fastest) + p.spin[2]) * t.mass * t.rGyrRoll * t.rGyrRoll + a.torque[2]
    out.roll = clamp((twist / (a.qd * S * t.span * t.clDeltaA) + p.aileron) / t.maxAileron, -e.roll / 100, e.roll / 100)
  }

  // The stick that brings the G it reads to `want`.
  const pulls = (want: number) => {
    const rate = (g * (reads - cos * level)) / v + ((quickPitch / 2) * (want - reads)) / perAlpha
    const twist = quickPitch * (rate - p.spin[0]) * t.mass * t.rGyrPitch * t.rGyrPitch - a.torque[0]
    return (twist / (a.qd * S * chord * t.cmDeltaE) + p.elevator) / t.maxElevator
  }
  if (goals.altitude !== undefined) out.pitch = clamp(pulls(clamp(lift / level, least, most)), -e.pitch / 100, e.pitch / 100)
  else if (level > 0) {
    const turn = Math.min(((cos / level - cos) * perG) / elevator, e.pitch / 100)
    out.pitch = Math.max(p.pitch, Math.min(p.pitch + turn, pulls(most)))
  }
  return out
}
