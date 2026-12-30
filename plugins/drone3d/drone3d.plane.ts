// An FPV plane, a pusher seen from its own camera: a flying wing, or a plane with a tail and a rudder. Both fly by what is here and
// differ in their numbers. `fly` (`drone3d.sim.ts`) sends a row here when its `drone` is a name of `world.drone3d.planes`,
// whatever the scene's `modeling`. The row is a drone's row, and the sticks are a drone's.
//
// Each plane by its name:
//   mass        kg.
//   thrust      N, its motor at full with the plane standing still.
//   motor       s, the motor's lag.
//   pitchSpeed  m/s, how fast it goes along its nose when its propeller pushes no more.
//   cruise      m/s, how fast it flies level with the throttle stick in its middle. From there on its sticks turn it fully.
//   wing        { area, lift, stall }: m²; the lift coefficient for each radian its nose is over the way it moves; ° it stalls at.
//   drag        { body, lift, side }: coefficients on the wing's area. Of all of it; for making lift, times the lift coefficient
//               squared; and of its side, for each radian it slips sideways.
//   rates       { pitch, yaw, roll }, a drone's (`ratesOf`): °/s its sticks ask for at `cruise`. A plane with no rudder has a yaw of 0s.
//   turning     [pitch, yaw, roll], rad/s², the most each turn rate changes by.
//   steady      1/s, how fast the air brings its nose round to the way it moves.
//   radius, bounce, scrape, crash, camera, eye, cg   a drone's.
//
// THE WING lifts by the angle it meets the air at and by the square of its speed. Past `stall` the air lets go of it: over SPLIT it
// becomes a flat plate, which lifts less and drags far more.
//
// THE STICKS ask for a turn rate, and let go it stays tipped as it is, as a drone does. They turn it by the air over its surfaces, so
// the slower it is the less they do. Stalled, the elevator does nothing, and the air turns the nose down to where the plane
// is going until the wing flies again. A sideslip is turned out the same way at any time, which is how a banked plane comes round.
//
// THE THROTTLE's middle is the share of its thrust that holds it level at `cruise`, worked out from its other numbers. The bottom is
// none, and it glides; the top is all of it.
//
// Crashed, its motor and its sticks are off and its wing lifts nothing, until the game puts it back. It has no wind and no battery.
import type { Row, W } from '#engine/engine.ts'
import * as math from '#plugins/math/math.sim.ts'
import { AIR } from './drone3d.build.ts'
import { moved, ratesOf, spun, turned, type Rate } from './drone3d.sim.ts'

export type Plane = {
  mass: number; thrust: number; motor: number; pitchSpeed: number; cruise: number
  wing: { area: number; lift: number; stall: number }
  drag: { body: number; lift: number; side: number }
  rates: { pitch: Rate; yaw: Rate; roll: Rate }
  turning: number[]; steady: number
  radius: number; bounce: number; scrape: number; crash: number
  camera: number; eye: number[]; cg: number[]
}

const DEG = Math.PI / 180
const SPLIT = 0.1 // rad past its stall over which the air lets go of the wing
const hold = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))

/** The wing with the air coming at it `angle` radians from under its nose: its lift and drag coefficients, and how stalled it is, 0 to 1. */
function winged({ wing, drag }: Plane, angle: number) {
  const stalled = hold((Math.abs(angle) - wing.stall * DEG) / SPLIT, 0, 1), s = math.sin(angle)
  const flown = wing.lift * angle * (1 - stalled)
  return { lift: flown + stalled * math.sin(2 * angle), drag: drag.body + drag.lift * flown * flown + stalled * 2 * s * s, stalled }
}

/** Level at its `cruise`: how far its nose is up, radians, and the share of its thrust that takes. */
function cruising(k: Plane, gravity: number) {
  const push = 0.5 * AIR * k.cruise * k.cruise * k.wing.area
  let low = 0, high = k.wing.stall * DEG
  for (let i = 0; i < 30; i++) {
    const angle = (low + high) / 2, { lift, drag } = winged(k, angle)
    if (push * (lift + drag * math.tan(angle)) < k.mass * gravity) low = angle
    else high = angle
  }
  const thrust = (push * winged(k, high).drag) / math.cos(high)
  // Held short of none and of all: the stick has some of its way on each side of its middle.
  return { angle: high, share: hold(thrust / (k.thrust * Math.max(0.01, 1 - k.cruise / k.pitchSpeed)), 0.01, 0.99) }
}

/** The plane flying level at its `cruise` along (sin yaw, cos yaw), its throttle stick in the middle: what a rule writes on its row. */
export function launched(k: Plane, gravity: number, yaw: number) {
  const { angle, share } = cruising(k, gravity), round = (yaw + Math.PI) / 2 // its nose is −Z
  const [s, c, up, along] = [math.sin(round), math.cos(round), math.sin(angle / 2), math.cos(angle / 2)]
  return { rot: [c * up, s * along, -s * up, c * along], vel: [math.sin(yaw) * k.cruise, 0, math.cos(yaw) * k.cruise], thrust: share }
}

/** One step of the plane `me`. */
export function flyPlane(me: Row, w: W, dt: number) {
  const d = me.data, { gravity, planes } = w.world.drone3d as { gravity: number; planes: Record<string, Plane> }
  const k = planes[d.drone]
  const [x, y, z, s] = d.rot
  const [side, rise, back] = turned([-x, -y, -z, s], d.vel) // its way through the air: to its right, up and back
  const speed = math.hypot(side, rise, back), flow = math.hypot(rise, back)
  const angle = flow > 0 ? math.atan2(-rise, -back) : 0, { lift, drag, stalled } = winged(k, angle)

  if (d.crashed) d.thrust = 0
  else {
    const middle = math.log(cruising(k, gravity).share) / math.log(0.5)
    d.thrust += (math.pow((1 + d.throttle) / 2, middle) - d.thrust) * (1 - math.exp(-dt / k.motor))
    const bite = hold(-back / k.cruise, 0, 1), air = k.steady * Math.min(1, speed / k.cruise)
    const over = Math.sign(angle) * Math.max(0, Math.abs(angle) - k.wing.stall * DEG), slip = speed > 0 ? math.asin(hold(side / speed, -1, 1)) : 0
    const asked = [
      -ratesOf(k.rates.pitch, d.pitch) * DEG * bite * (1 - stalled) - air * over,
      -ratesOf(k.rates.yaw, d.yaw) * DEG * bite - air * slip,
      -ratesOf(k.rates.roll, d.roll) * DEG * bite,
    ]
    d.spin = d.spin.map((now: number, i: number) => now + hold(asked[i] - now, -k.turning[i] * dt, k.turning[i] * dt))
    d.rot = spun(d.rot, d.spin, dt)
  }

  // Lift is square to the air that crosses the wing, drag is against all of it, and thrust is along the nose.
  const push = 0.5 * AIR * k.wing.area, up = d.crashed ? 0 : push * flow * lift, against = push * speed * drag
  const thrust = k.thrust * d.thrust * Math.max(0, 1 + back / k.pitchSpeed)
  const force = turned(d.rot, [-(push * speed * k.drag.side + against) * side, -up * back - against * rise, up * rise - against * back - thrust])
  d.vel = d.vel.map((v: number, i: number) => v + (force[i] / k.mass - (i === 1 ? gravity : 0)) * dt)
  moved(d, k, w, dt)
}
