// The server half of drone3d: racing drones, each flown by an FPV radio's two sticks in rate flight ("acro")
// with air mode. A stick sets how fast the drone turns about its own axis, and let go it stays turned as
// it is: nothing levels it. Its thrust pushes out of its own top, so the way it is tipped is the way it
// goes. Air mode is that turning never asks the throttle: at none it turns as fast as at full.
//
// It has no row of its own. A game's kind, its seat's `player`, is the drone: the kind's rule calls
// `fly(me, w, dt)` each step, and spreads `sticks` into its acts. The row carries:
//   drone                 which drone it is, its name in `world.drone3d.drones`. It flies by that entry's numbers
//                         from the step after it is written.
//   pos, rot, vel, spin   where it is (m), its attitude (a quaternion [x, y, z, w], body to world), its
//                         velocity (m/s, world) and its angular velocity (rad/s, in its body).
//   thrust                what its motors give now, 0 to 1 of all they have.
//   throttle, yaw, pitch, roll   the sticks, each -1 to 1: throttle up, nose right, nose down (the stick
//                         pushed forward), right side down.
//   crashed               true once it has hit something harder than its `crash`. Its motors are off and
//                         its sticks do nothing until the game clears it.
// A drone with a `gimbal` carries two more, in either modeling:
//   look                  the stick that aims its camera, [across, up], each -1 to 1.
//   aim                   the way its camera looks in the world, [heading, tilt], °: turned left from −Z, and up from level.
//                         The drone's own turning never changes it. Null until its first step, which sets it along the nose.
// A rule sets the row down where it starts; this plugin writes the rest.
//
// REALISTIC MODELING. All of the above is simple modeling, which a drone flies by unless its scene says otherwise. With
// `world.drone3d.modeling: 'realistic'` it is flown from its parts instead (`drone3d.realistic.ts`): a battery that sags and runs
// down, four motors, four propellers, a flight controller, and the air round it. The row then carries two more:
//   mode        how the sticks fly it: 'acro', 'angle', 'horizon', 'trainer', 'altitude', 'position', 'cinema', 'rescue',
//               'launch', 'turtle' or '3d' (THE MODES, `drone3d.controller.ts`). The act `mode` sets it.
//   flight      its battery, motors and controller as they are now (`Flight`, `drone3d.realistic.ts`). A rule sets it to null
//               to hand over a whole drone with a full battery.
// Of a drone's entry it reads `build` (`drone3d.build.ts`), `bounce`, `crash`, `camera`, `eye` and `cg`.
//
// PLANES. A row whose `drone` is a name of `world.drone3d.planes` is an FPV plane, flown as one in either modeling
// (`drone3d.plane.ts`, which says what a plane's entry holds). Its row is a drone's, and nothing draws it.
//
// What never changes is the scene's `world.drone3d`:
//   modeling    'simple' or 'realistic'. With none, simple.
//   air         the wind and the warmth, for realistic modeling (`drone3d.air.ts`).
//   parts       the game's own parts, for realistic modeling (`drone3d.build.ts`).
//   gravity     m/s², down.
//   drones      each drone by its name, its flight profile:
//     mass      kg.
//     thrust    N, all four motors at full.
//     motor     s, the motors' lag: the time constant their thrust and the drone's turning answer with.
//     drag      { rotor: [x, y, z], air }: the propellers' drag, N per m/s along each axis of the body, and
//               the air's on all of it, N per (m/s)².
//     turning   [pitch, yaw, roll], rad/s², the most the motors can change each turn rate by.
//     rates     { pitch, yaw, roll }, each { center, max, expo }: Betaflight's Actual Rates, in its own
//               numbers: °/s of centre sensitivity, °/s at full stick, expo 0 to 1.
//     radius    m, the ball it hits things as.
//     bounce    the share of the speed into a surface it comes off with.
//     scrape    the share of the speed along a surface it loses to it at each touch.
//     crash     m/s into a surface, past which it is crashed.
//     camera    °, how far its camera is tilted up, 0 straight along its nose and 90 straight up (`drone3d.plugin.ts`).
//     eye       [x, y, z] m, its camera's lens in the frame of the item it is drawn as.
//     cg        [x, y, z] m, its middle in that frame, the point that is at the row's `pos`.
//     gimbal    for a drone whose camera is on one: { rate, at, lens }. rate, °/s its stick turns it at pushed all the way;
//               at, [x, y, z] m, the middle it turns about in that frame; lens, m from there to its lens.
//   planes      each plane by its name (PLANES, above).
//   osd         true for the OSD on the screen (`drone3d.osd.ts`).
//   signal      how the picture gets worse the farther the drone is from its pilot (`drone3d.signal.ts`).
//   mods        { meets: ['<a>', …] }: the plugins whose `plugins/<a>/<a>.drone3d.ts` say what it hits
//               (`Meet`): terrain3d's land, shapes3d's shapes. With none it flies through everything.
//               `items: '<a>'`: the plugin that draws them (`drone3d.plugin.ts`).
//
// THE THROTTLE. A radio's throttle stays where it is put; a gamepad's springs back to its middle. So the
// stick's bottom is no thrust, its top all of it, and its middle what holds this drone up level:
// ((1 + stick) / 2)^p, `p` worked out from the drone's own weight and thrust.
//
// FRAMES. World: y up, metres. Body: +X its right, +Y its top, −Z its nose, so the stick's nose down is a
// turn about −X, nose right about −Y and right side down about −Z.
import type { Kind, Row, W } from '#engine/engine.ts'
import * as math from '#plugins/math/math.sim.ts'
import { modsOf } from '#addons/scenemanager/scenemanager.addon.ts'
import type { Build } from './drone3d.build.ts'
import { MODES } from './drone3d.controller.ts'
import { flyPlane } from './drone3d.plane.ts'
import { flyRealistic } from './drone3d.realistic.ts'

export type Rate = { center: number; max: number; expo: number }
export type Drone = {
  mass: number; thrust: number; motor: number
  drag: { rotor: number[]; air: number }
  turning: number[]
  rates: { pitch: Rate; yaw: Rate; roll: Rate }
  radius: number; bounce: number; scrape: number; crash: number
  camera: number; eye: number[]; cg: number[]
  build?: Build; gimbal?: Gimbal
}
export type Gimbal = { rate: number; at: number[]; lens: number }
/** Where a ball of `radius` moved `far` metres along the unit `dir` from `from` first touches what a plugin
 *  holds: `t` metres along, and `normal`, the way the surface faces the ball. */
export type Meet = (w: W, from: number[], dir: number[], far: number, radius: number) => { t: number; normal: number[] } | undefined

// Metres the ball is left clear of a surface it touched, so the next line from there starts outside it.
const CLEAR = 1e-3
// Surfaces met in one step, a corner's three and one more.
const TOUCHES = 4

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** `v` turned by the quaternion `q`. */
export function turned([x, y, z, s]: number[], v: number[]): number[] {
  const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0])
  return [v[0] + s * tx + y * tz - z * ty, v[1] + s * ty + z * tx - x * tz, v[2] + s * tz + x * ty - y * tx]
}

/** The attitude `q` after turning at `spin` (rad/s, body) for `dt`. */
export function spun(q: number[], spin: number[], dt: number): number[] {
  const rate = math.hypot(spin[0], spin[1], spin[2])
  if (rate === 0) return q
  const k = math.sin((rate * dt) / 2) / rate, d = math.cos((rate * dt) / 2)
  const [a, b, c] = [spin[0] * k, spin[1] * k, spin[2] * k]
  const [x, y, z, s] = q
  const out = [s * a + x * d + y * c - z * b, s * b - x * c + y * d + z * a, s * c + x * b - y * a + z * d, s * d - x * a - y * b - z * c]
  const l = math.hypot(...out)
  return out.map(v => v / l)
}

/** °/s a stick at `x` asks for: Betaflight's `applyActualRates`. */
export function ratesOf({ center, max, expo }: Rate, x: number): number {
  const curve = Math.abs(x) * (math.pow(x, 5) * expo + x * (1 - expo))
  return x * center + Math.max(0, max - center) * curve
}

/** The share of all its thrust a throttle stick at `stick` asks for (THE THROTTLE, above). */
export function thrustOf(k: Drone, gravity: number, stick: number): number {
  const p = math.log((k.mass * gravity) / k.thrust) / math.log(0.5)
  return math.pow((1 + stick) / 2, p)
}

// The gimbal's camera turned by its stick.
function aimed(d: Row['data'], { rate }: Gimbal, dt: number) {
  const [x, , z] = turned(d.rot, [0, 0, -1])
  const [heading, up] = d.aim ?? [(math.atan2(-x, -z) * 180) / Math.PI, 0]
  d.aim = [heading - d.look[0] * rate * dt, up + d.look[1] * rate * dt]
}

/** One step of the drone or the plane `me`. */
export function fly(me: Row, w: W, dt: number) {
  if (w.world.drone3d.planes?.[me.data.drone]) return flyPlane(me, w, dt)
  const { gimbal } = w.world.drone3d.drones[me.data.drone] as Drone
  if (gimbal) aimed(me.data, gimbal, dt)
  if (w.world.drone3d.modeling === 'realistic') return flyRealistic(me, w, dt)
  const d = me.data
  const { gravity, drones } = w.world.drone3d as { gravity: number; drones: Record<string, Drone> }
  const k = drones[d.drone]
  const answer = 1 - math.exp(-dt / k.motor)

  if (d.crashed) d.thrust = 0
  else {
    d.thrust += (thrustOf(k, gravity, d.throttle) - d.thrust) * answer
    const asked = [-ratesOf(k.rates.pitch, d.pitch), -ratesOf(k.rates.yaw, d.yaw), -ratesOf(k.rates.roll, d.roll)]
    d.spin = d.spin.map((now: number, i: number) => {
      const most = k.turning[i] * dt
      return now + Math.max(-most, Math.min(most, ((asked[i] * Math.PI) / 180 - now) * answer))
    })
    d.rot = spun(d.rot, d.spin, dt)
  }

  const up = turned(d.rot, [0, 1, 0])
  const [x, y, z, s] = d.rot
  const through = turned([-x, -y, -z, s], d.vel)
  const rotor = turned(d.rot, through.map((v, i) => -k.drag.rotor[i] * v))
  const speed = math.hypot(d.vel[0], d.vel[1], d.vel[2])
  d.vel = d.vel.map((v: number, i: number) =>
    v + ((up[i] * d.thrust * k.thrust + rotor[i] - k.drag.air * speed * v) / k.mass - (i === 1 ? gravity : 0)) * dt)
  moved(d, k, w, dt)
}

/** The row `d` moved on its `vel` for `dt`, as the ball of `k`, off whatever it hits. */
export function moved(d: Row['data'], k: Pick<Drone, 'radius' | 'bounce' | 'scrape' | 'crash'>, w: W, dt: number) {
  const meets = modsOf<Meet>(w.world, 'drone3d', 'meets')
  let left = dt
  for (let n = 0; n < TOUCHES; n++) {
    const far = math.hypot(d.vel[0], d.vel[1], d.vel[2]) * left
    if (far === 0) break
    const dir = d.vel.map((v: number) => (v * left) / far)
    let hit: ReturnType<Meet>
    for (const meet of meets) hit = meet(w, d.pos, dir, hit ? hit.t : far, k.radius) ?? hit
    if (!hit) {
      d.pos = d.pos.map((p: number, i: number) => p + dir[i] * far)
      break
    }
    const { t, normal } = hit
    d.pos = d.pos.map((p: number, i: number) => p + dir[i] * t + normal[i] * CLEAR)
    const into = -dot(d.vel, normal)
    if (into > k.crash) d.crashed = true
    d.vel = d.vel.map((v: number, i: number) => (v + normal[i] * into) * (1 - k.scrape) + normal[i] * into * k.bounce)
    left *= 1 - t / far
  }
}

const stick = (x: unknown, y: unknown): [number, number] | undefined =>
  Number.isFinite(x) && Number.isFinite(y) ? [Math.max(-1, Math.min(1, x as number)), Math.max(-1, Math.min(1, y as number))] : undefined

/** The two sticks as acts, for the kind that is the drone: `left` throttle and yaw, `right` pitch and roll
 *  (a radio's mode 2), `x` to the right and `y` toward the player. `mode` is how they fly it, in realistic modeling. `lift` is
 *  the throttle by itself, up positive, `turn` the yaw, right positive, and `look` the gimbal's stick. */
export const sticks: NonNullable<Kind['acts']> = {
  left(me, _w, _seat, x: unknown, y: unknown) {
    const at = stick(x, y)
    if (at) Object.assign(me.data, { yaw: at[0], throttle: -at[1] })
  },
  right(me, _w, _seat, x: unknown, y: unknown) {
    const at = stick(x, y)
    if (at) Object.assign(me.data, { roll: at[0], pitch: -at[1] })
  },
  lift(me, _w, _seat, up: number) { me.data.throttle = up },
  turn(me, _w, _seat, right: number) { me.data.yaw = right },
  look(me, _w, _seat, x: number, y: number) { me.data.look = [x, -y] },
  mode(me, _w, _seat, name: string) {
    if (name in MODES) me.data.mode = name
  },
}
