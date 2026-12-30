// flight3d's VTOL: a plane that takes off and lands straight up and down on its engine. `"vtol": true` on a plane's entry of
// `world.flight3d.planes` is all it takes, on any plane, and is all there is to write for one.
//
// THE ANGLE. Such a plane's row has its engine's `angle`, degrees: 0 pushes it along its nose, as every plane's engine does,
// 90 points the engine down and pushes it straight up, and it holds any angle between. A rule writes `angling`, -1 to 1, which
// way it is being turned (+ down), and `stepPlane` moves it. The same weight, wing, drag and momentum fly the plane at every
// angle: `aero` (`flight3d.sim.ts`) points the engine's push along it, and that is all that changes.
//
// THE FLIGHT COMPUTER, `computer`. In a hover there is no air over the surfaces to turn the plane by, so while the engine is
// turned down the computer turns it: level with the stick let go, tipped the way the stick is pushed, and round by the rudder.
// Tipped forward, the engine pushes it forward. Turning it is all the computer does. It never works the lever, brakes the plane
// or holds its place or height, so what speed it has it keeps. `stepPlane` flies the computer's turning and the air's mixed by
// the sine of the angle: the computer's alone at 90, the air's alone at 0. It has nothing to do with `flight3d.autopilot.ts`.
//
// Its numbers are the scene's, one set for all its planes, `world.flight3d.vtol`:
//   turn      degrees a second the engine turns at full `angling`.
//   lean      degrees full stick tips the plane.
//   yaw       degrees a second full rudder turns it.
//   righting  1/s, how quickly it comes to the attitude asked.
//   lift      the least a full lever pushes with the engine straight down, times the plane's weight, so a plane whose engine is
//             weaker than its weight goes up too. It fades with the sine of the angle to the plane's own thrust at 0.
import * as math from '#plugins/math/math.sim.ts'
import { fromAttitude, rotate, unrotate, type Plane, type Stick, type Vec3 } from './flight3d.sim.ts'
import { times } from './flight3d.hover.ts'

export type Vtol = { turn: number; lean: number; yaw: number; righting: number; lift: number }

const DEG = Math.PI / 180
const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x)

/** The way `p`'s engine pushes it, in the body frame: its nose at 0 degrees, straight up at 90. */
export function pushWay(p: Pick<Plane, 'angle'>): Vec3 {
  const a = (p.angle ?? 0) * DEG
  return [0, math.sin(a), -math.cos(a)]
}

/** How the flight computer turns `p` on `stick`, rad/s² in the body. */
export function computer(p: Plane, stick: Stick, k: Vtol): Vec3 {
  const nose = rotate(p.rot, [0, 0, -1])
  const lean = k.lean * DEG, bank = clamp(stick.roll, -1, 1) * lean
  const attitude = times(fromAttitude(math.atan2(nose[0], -nose[2]), clamp(stick.pitch, -1, 1) * lean), [0, 0, -math.sin(bank / 2), math.cos(bank / 2)])
  // The turn from its attitude to that one, about one body axis, closed on critically damped.
  const [x, y, z, w] = times([-p.rot[0], -p.rot[1], -p.rot[2], p.rot[3]], attitude)
  const s = math.hypot(x, y, z), off = s > 1e-9 ? (2 * math.atan2(w < 0 ? -s : s, Math.abs(w))) / s : 0
  const spin = unrotate(p.rot, [0, -clamp(stick.yaw, -1, 1) * k.yaw * DEG, 0]), r = k.righting
  return [x, y, z].map((v, i) => r * r * v * off - 2 * r * (p.spin[i] - spin[i]))
}
