// flight3d's rocket: games/flight's Saturn V over flat ground, launched, lifted by its throttle, steered and flown the way
// it points; and its engines' exhaust.
import { expect, test } from 'vitest'
import type { Plugins } from '#engine/browser.ts'
import type { Row } from '#engine/engine.ts'
import scene from '#games/flight/rocket_launch.scene.json' with { type: 'json' }
import { sources } from './flight3d.particle3d.ts'
import { launch } from './flight3d.rocket.ts'
import { fromAttitude, rotate, step, type Flight, type Plane } from './flight3d.sim.ts'

const DT = 1 / 60
const f = { ...scene.world.flight3d, mods: {} } as unknown as Flight
const { stand } = f.rockets!.saturn_v
const fly = (p: Plane, seconds: number) => { for (let i = 0; i < seconds / DT; i++) step(p, f, DT, () => 0) }
const nose = (p: Plane) => rotate(p.rot, [0, 0, -1])
const standing = (over: Partial<Plane> = {}): Plane => ({
  type: 'saturn_v', pos: [0, stand, 0], rot: fromAttitude(0, Math.PI / 2), vel: [0, 0, 0], spin: [0, 0, 0],
  aileron: 0, elevator: 0, rudder: 0, pitch: 0, roll: 0, yaw: 0, throttle: 0, throttling: 0, airbrake: 0, gear: 0, gearDown: false, crashed: false, broken: [], ignited: false, ...over,
})

test('it stands still until it is launched and its throttle is up enough', () => {
  const unlit = standing({ throttle: 1 }), shut = standing(), low = standing({ throttle: 0.4 })
  launch(shut)
  launch(low)
  for (const p of [unlit, shut, low]) {
    fly(p, 5)
    expect(p.pos).toEqual([0, stand, 0])
    expect(p.crashed).toBe(false)
  }
})

test('launched, its throttle pushed up takes it straight up', () => {
  const p = standing({ throttling: 1 })
  launch(p)
  fly(p, 10)
  expect(p.pos[1]).toBeGreaterThan(stand + 200)
  expect(Math.hypot(p.pos[0], p.pos[2])).toBeLessThan(0.1)
})

test('the stick turns it, it holds there when let go, and it flies the way it points', () => {
  const p = standing({ throttle: 1 })
  launch(p)
  fly(p, 5)
  p.yaw = 1
  fly(p, 2)
  p.yaw = 0
  fly(p, 2)
  const held = nose(p)
  expect(held[0]).toBeGreaterThan(0.5)
  fly(p, 5)
  nose(p).forEach((v, i) => expect(v).toBeCloseTo(held[i], 3))
  const speed = Math.hypot(...p.vel)
  expect(p.vel.reduce((s, v, i) => s + v * held[i], 0) / speed).toBeGreaterThan(0.99)
})

test('it crashes into the ground fast, and stands on it when it comes down slowly', () => {
  const fast = standing({ pos: [0, stand + 200, 0] }), slow = standing({ pos: [0, stand + 5, 0] })
  fly(fast, 10)
  fly(slow, 5)
  expect(fast.crashed).toBe(true)
  expect(slow.crashed).toBe(false)
  expect(slow.pos[1]).toBe(stand)
})

test('its five engines throw the rocket\'s exhaust out of its tail, by the throttle once it is launched', () => {
  const thrown = (ignited: boolean) => {
    const row = { id: 7, kind: 'plane', data: standing({ throttle: 0.7, ignited }) } as unknown as Row
    return sources({ wire: { scene: { world: { flight3d: f } }, rows: [row] }, render3d: { camera: { position: { toArray: () => [0, 0, 0] } } } } as unknown as Plugins)
  }
  const list = thrown(true)
  expect(list.map(s => s.effect)).toEqual(Array(5).fill('flight3d/rocket'))
  for (const s of list) {
    expect(s.at[1]).toBeCloseTo(0, 6)
    expect(s.dir![1]).toBeCloseTo(-1, 6)
    expect(s.drivers.throttle).toBe(0.7)
  }
  for (const s of thrown(false)) expect(s.drivers.throttle).toBe(0)
})
