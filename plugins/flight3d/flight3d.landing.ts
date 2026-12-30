// flight3d's landing: what a plane does when it meets the ground (`flight3d.sim.ts`, `stepPlane`), in a scene with a
// `world.flight3d.landing` for a plane whose `gear` has a `stand`. One thing decides it: how fast the plane and the
// ground are closing, m/s. Faster than `landing.hard` is a crash, and anything slower stays on the ground.
//
// On the ground it stands `gear.stand` over it, its gear down whether or not the button put it down. The throttle pushed down brakes it, `landing.brake`, to a stop. Its wings
// come level at `landing.settle`; its nose is the stick's, never below level, and slower than its stall speed it comes
// to `gear.sit`, the way it sits parked. The engine and the wing work as they do in the air, so the throttle pushed up
// rolls it along, and it leaves the ground when its lift carries it.
//
// Nothing of it is on the row: a plane is on the ground when its `pos` is.
import * as math from '#plugins/math/math.sim.ts'
import { fromAttitude, rotate, type Gear, type Landing, type Plane, type Vec3 } from './flight3d.sim.ts'

const toward = (now: number, want: number, step: number) => (now < want ? Math.min(now + step, want) : Math.max(now - step, want))

/** `p`, flown this step from `was` to its `pos`, met with the ground: where it crashed, or undefined when it did not, with
 *  `p` put on the ground if it is down. The path is checked every `sweep` metres; `stall` is its stall speed, m/s, and
 *  `throttling` which way its lever is pushed. */
export function touch(p: Plane, was: Vec3, k: Landing, gear: Required<Gear>, ground: (x: number, z: number) => number, sweep: number, stall: number, throttling: number, dt: number): Vec3 | undefined {
  const now = p.pos
  const over = (at: Vec3) => at[1] - ground(at[0], at[2]) - gear.stand
  const from = over(was)
  const n = Math.max(1, Math.ceil(math.hypot(now[0] - was[0], now[1] - was[1], now[2] - was[2]) / sweep))
  for (let i = 1; i <= n; i++) {
    const s = i / n, at = was.map((v, j) => v + (now[j] - v) * s), gap = over(at)
    if (gap <= 0 && from - gap > k.hard * s * dt) return [at[0], ground(at[0], at[2]), at[2]]
  }
  if (over(now) > 0) return undefined

  // Down: on its wheels, moving along the ground, braked.
  p.gear = 1
  p.gearDown = true
  const floor = ground(now[0], now[2]), speed = math.hypot(p.vel[0], p.vel[2])
  const keep = throttling < 0 && speed > 0 ? Math.max(0, speed + throttling * k.brake * dt) / speed : 1
  p.pos = [now[0], floor + gear.stand, now[2]]
  p.vel = [p.vel[0] * keep, ((floor - ground(was[0], was[2])) / dt) * keep, p.vel[2] * keep]

  // Its nose and wings, settling.
  const nose = rotate(p.rot, [0, 0, -1]), right = rotate(p.rot, [1, 0, 0]), up = rotate(p.rot, [0, 1, 0])
  const slow = speed < stall, turn = k.settle * dt
  const pitch = math.asin(Math.max(-1, Math.min(1, nose[1])))
  const [x, y, z, w] = fromAttitude(math.atan2(nose[0], -nose[2]), slow ? toward(pitch, gear.sit, turn) : pitch < 0 ? toward(pitch, 0, turn) : pitch)
  const bank = toward(math.atan2(-right[1], up[1]), 0, turn), s = math.sin(-bank / 2), c = math.cos(bank / 2)
  p.rot = [x * c + y * s, y * c - x * s, z * c + w * s, w * c - z * s]
  // The step it touches (off the ground before it, past rounding) it stops turning, so a pull at the touch does not throw it back up.
  if (from > 1e-6) p.spin = [0, 0, 0]
  else p.spin = [slow ? 0 : pitch <= 0 ? Math.max(0, p.spin[0]) : p.spin[0], p.spin[1], 0]
  return undefined
}
