// flight3d's landing: every plane of games/flight's `damage` scene over flat ground, landed, braked to a stop and flown off.
import { expect, test } from 'vitest'
import damage from '#games/flight/damage.scene.json' with { type: 'json' }
import { airframeOf, fromHeading, rotate, stallSpeed, step, type Flight, type Plane } from './flight3d.sim.ts'

const DT = 1 / 60
const f = damage.world.flight3d as unknown as Flight
const TYPES = Object.keys(f.planes)
const flat = () => 0
const stall = (type: string) => stallSpeed(airframeOf(f, type), f.gravity, f.air.density)
const standing = (p: Plane) => f.planes[p.type].gear.stand!
const speed = (p: Plane) => Math.hypot(...p.vel)
const fly = (p: Plane, seconds: number) => { for (let i = 0; i < seconds / DT; i++) step(p, f, DT, flat) }
/** A plane a metre off the ground, flying north half as fast again as it stalls and coming down at `sink` m/s, its lever shut. */
const comingDown = (type: string, sink: number): Plane => ({
  type, pos: [0, f.planes[type].gear.stand! + 1, 0], rot: fromHeading(0), vel: [0, -sink, -1.5 * stall(type)], spin: [0, 0, 0],
  aileron: 0, elevator: 0, rudder: 0, pitch: 0, roll: 0, yaw: 0, throttle: 0, throttling: 0, airbrake: 0, gear: 0, gearDown: false, crashed: false, broken: [],
})
const stopped = (type: string) => { const p = comingDown(type, 3); p.throttling = -1; fly(p, 30); p.throttling = 0; return p }

test('every plane that comes down gently stays on the ground, rolls on, and stops when the throttle is held down', () => {
  for (const type of TYPES) {
    const p = comingDown(type, 3)
    fly(p, 2)
    expect(p.crashed, type).toBe(false)
    expect(p.pos[1], type).toBe(standing(p))
    expect(p.gear, type).toBe(1)
    const rolling = speed(p)
    expect(rolling, type).toBeGreaterThan(stall(type))
    p.throttling = -1
    fly(p, 1)
    expect(speed(p), type).toBeLessThan(rolling - 10)
    fly(p, 30)
    p.throttling = 0
    fly(p, 5)
    expect(speed(p), type).toBe(0)
    expect(p.pos[1], type).toBe(standing(p))
  }
})

test('a plane that comes down hard crashes', () => {
  const p = comingDown('fa18c', 40)
  fly(p, 1)
  expect(p.crashed).toBe(true)
  expect(speed(p)).toBe(0)
})

test.skip('throttled up from a stop, every plane rolls, stays down while it is slow, and flies off on its lift', () => {
  for (const type of TYPES) {
    const p = stopped(type)
    p.throttling = 1
    p.pitch = 1
    fly(p, 1)
    expect(speed(p), type).toBeGreaterThan(1)
    expect(p.pos[1], type).toBe(standing(p))
    for (let i = 0; i < 40 / DT && p.pos[1] < 50; i++) {
      // The nose held a little up once it is fast.
      p.pitch = speed(p) > 1.3 * stall(type) && Math.asin(rotate(p.rot, [0, 0, -1])[1]) < 0.15 ? 1 : 0
      step(p, f, DT, flat)
    }
    expect(p.crashed, type).toBe(false)
    expect(p.pos[1], type).toBeGreaterThanOrEqual(50)
  }
})
