// flight3d's VTOL: every plane of games/flight's `damage` scene with `vtol: true` on it and nothing else, over flat ground, flown
// as a player flies it: straight up, forward by the engine's angle, and off on its wing.
import { expect, test } from 'vitest'
import damage from '#games/flight/damage.scene.json' with { type: 'json' }
import { airframeOf, fromAttitude, fromHeading, rotate, stallSpeed, step, type Flight, type Plane } from './flight3d.sim.ts'

const DT = 1 / 60
const f = structuredClone(damage.world.flight3d) as unknown as Flight
for (const plane of Object.values(f.planes)) plane.vtol = true
const TYPES = Object.keys(f.planes)
const flat = () => 0
const fly = (p: Plane, seconds: number, ff = f) => { for (let i = 0; i < seconds / DT; i++) step(p, ff, DT, flat) }
const nose = (p: Plane) => Math.asin(rotate(p.rot, [0, 0, -1])[1])
const ahead = (p: Plane) => -p.vel[2]
/** A plane parked on the ground, facing north, its lever shut and its engine at 0. */
const parked = (type: string): Plane => ({
  type, pos: [0, f.planes[type].gear.stand!, 0], rot: fromAttitude(0, f.planes[type].gear.sit!), vel: [0, 0, 0], spin: [0, 0, 0],
  aileron: 0, elevator: 0, rudder: 0, pitch: 0, roll: 0, yaw: 0, throttle: 0, throttling: 0, airbrake: 0, gear: 1, gearDown: true, crashed: false, broken: [],
})
const turn = (p: Plane, to: number) => {
  p.angling = Math.sign(to - (p.angle ?? 0))
  while (Math.abs(p.angle! - to) > 0.3 || p.angle === undefined) step(p, f, DT, flat)
  p.angling = 0
}
/** Taken up by its engine alone: 90 degrees, then the throttle and nothing else. */
const risen = (type: string) => {
  const p = parked(type)
  p.angling = 1
  fly(p, 4)
  p.angling = 0
  p.throttling = 1
  for (let i = 0; i < 30 / DT && p.pos[1] < 100; i++) step(p, f, DT, flat)
  p.throttling = 0
  return p
}

test('any plane switched to VTOL goes straight up over its spot on the throttle alone, and goes on up when the key is let go', () => {
  for (const type of TYPES) {
    const p = risen(type)
    expect(p.pos[1], type).toBeGreaterThanOrEqual(100)
    expect(Math.hypot(p.pos[0], p.pos[2]), type).toBeLessThan(1)
    expect(nose(p), type).toBeCloseTo(0, 2)
    const up = p.pos[1]
    fly(p, 3)
    expect(p.pos[1], type).toBeGreaterThan(up + 20)
  }
})

test('from the climb, 75 degrees moves it forward, 50 faster, and at 0 it flies on its wing', () => {
  for (const type of TYPES) {
    const p = risen(type), stall = stallSpeed(airframeOf(f, type), f.gravity, f.air.density)
    turn(p, 75)
    fly(p, 3)
    const slow = ahead(p)
    expect(slow, type).toBeGreaterThan(5)
    turn(p, 50)
    for (let i = 0; i < 40 / DT && ahead(p) < 1.5 * stall; i++) step(p, f, DT, flat)
    expect(ahead(p), type).toBeGreaterThan(slow)
    turn(p, 0)
    fly(p, 3)
    expect(p.crashed, type).toBe(false)
    expect(ahead(p), type).toBeGreaterThan(stall)
  }
})

test('in the hover the stick forward tips it and takes it forward, and let go it comes level and keeps its speed', () => {
  const p = risen('fa18c')
  p.pitch = -1
  fly(p, 3)
  expect(nose(p)).toBeLessThan(-0.3)
  const speed = ahead(p)
  expect(speed).toBeGreaterThan(5)
  p.pitch = 0
  fly(p, 5)
  expect(nose(p)).toBeCloseTo(0, 2)
  expect(ahead(p)).toBeGreaterThan(0.9 * speed)
})

test('with its engine at 0 a VTOL plane flies number for number as the same plane without the switch', () => {
  const plain = structuredClone(damage.world.flight3d) as unknown as Flight
  delete plain.planes.fa18c.vtol
  const air = { pos: [0, 1500, 0], rot: fromHeading(0), vel: [0, 0, -300], throttle: 0.7, pitch: 0.3, roll: 0.2 }
  const a = { ...parked('fa18c'), ...structuredClone(air) } as Plane, b = structuredClone(a)
  fly(a, 5)
  fly(b, 5, plain)
  for (const k of ['pos', 'rot', 'vel', 'spin', 'throttle'] as const) expect(a[k]).toEqual(b[k])
})
