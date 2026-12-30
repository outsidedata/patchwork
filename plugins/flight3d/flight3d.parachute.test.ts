// flight3d's parachute, flown in the game flight's own parachute scene: each control held turns it right round, both ways, and
// it turns about its canopy.
import { expect, test } from 'vitest'
import scene from '#games/flight/parachute.scene.json' with { type: 'json' }
import { fromAttitude, modelOf, rotate, step, type Flight, type Plane } from './flight3d.sim.ts'

const DT = 1 / 60
const f = scene.world.flight3d as unknown as Flight
/** The parachute in its glide, five seconds in, its stick let go. */
const gliding = () => {
  const p: Plane = {
    type: 'parachute', pos: [0, 3000, 0], rot: fromAttitude(0, 0.33), vel: [0, -4, -12.3], spin: [0, 0, 0],
    aileron: 0, elevator: 0, rudder: 0, pitch: 0, roll: 0, yaw: 0, throttle: 1, throttling: 0, airbrake: 0, gear: 0, gearDown: false, crashed: false, broken: [],
  }
  for (let i = 0; i < 5 / DT; i++) step(p, f, DT)
  return p
}
const canopy = (p: Plane) => rotate(p.rot, [0, modelOf(f, 'parachute').pivot!, 0]).map((v, i) => v + p.pos[i])

// The control, the body axis it turns the parachute about, and the way + turns it (`flight3d.sim.ts`, FRAMES AND SIGNS).
for (const [control, axis, way] of [['pitch', 0, 1], ['yaw', 1, -1], ['roll', 2, -1]] as const) {
  for (const stick of [1, -1]) {
    test(`${control} held at ${stick} turns the parachute right round that way`, () => {
      const p = gliding()
      p[control] = stick
      let turned = 0
      for (let i = 0; i < 6 / DT; i++) {
        step(p, f, DT)
        turned += p.spin[axis] * way * stick * DT
      }
      expect(turned).toBeGreaterThan(2 * Math.PI)
    })
  }
}

test('in a roll the canopy keeps to its path and the person swings over the top of it', () => {
  const p = gliding()
  p.roll = 1
  let over = false
  for (let i = 0; i < 3 / DT; i++) {
    const was = canopy(p)
    step(p, f, DT)
    canopy(p).forEach((v, k) => expect(v - was[k]).toBeCloseTo(p.vel[k] * DT, 6))
    over ||= p.pos[1] > canopy(p)[1] + 4
  }
  expect(over).toBe(true)
})
