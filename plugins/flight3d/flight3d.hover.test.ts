// flight3d's hover flown on its own: the jetpack of games/flight, with a button between hover and original mode.
import { expect, test } from 'vitest'
import sky from '#games/flight/sky.scene.json' with { type: 'json' }
import { fromHeading, rotate, step, type Flight, type Plane } from './flight3d.sim.ts'
import { hoverOf, readyHover, sightOf, switchMode } from './flight3d.hover.ts'

const DT = 1 / 60
const f = sky.world.flight3d as unknown as Flight
const k = hoverOf(f, 'jetpack')!
const at = (type: string, y: number, over: Partial<Plane> = {}): Plane => ({
  type, pos: [0, y, 0], rot: fromHeading(0), vel: [0, 0, 0], spin: [0, 0, 0], aileron: 0, elevator: 0, rudder: 0,
  pitch: 0, roll: 0, yaw: 0, throttle: 0, throttling: 0, airbrake: 0, gear: 0, gearDown: false, crashed: false, broken: [], ...over,
})
const hovering = (y = 400) => { const p = at('jetpack', y); readyHover(p, f, 0); return p }
const fly = (p: Plane, seconds: number, ground?: (x: number, z: number) => number, ff = f) => { for (let i = 0; i < seconds / DT; i++) step(p, ff, DT, ground) }
const speed = (p: Plane) => Math.hypot(...p.vel)
const headUp = (p: Plane) => rotate(p.rot, [0, 0, -1])[1]
const back = (p: Plane) => rotate(p.rot, [0, 1, 0])

test('in hover he is upright with his back behind him, goes gently each way the stick asks, and stops when it is let go', () => {
  const p = hovering()
  fly(p, 2)
  expect(p.pos).toEqual([0, 400, 0])
  expect(headUp(p)).toBeCloseTo(1, 6)
  expect(back(p)[2]).toBeCloseTo(1, 6) // facing north, his back is south of him
  const ways: [Partial<Plane>, number, number, number][] = [
    [{ pitch: -1 }, 2, -1, k.ahead], [{ pitch: 1 }, 2, 1, k.back], [{ yaw: 1 }, 0, 1, k.side], [{ yaw: -1 }, 0, -1, k.side],
    [{ throttling: 1 }, 1, 1, k.climb], [{ throttling: -1 }, 1, -1, k.sink],
  ]
  for (const [stick, axis, sign, most] of ways) {
    const q = Object.assign(hovering(), stick)
    fly(q, 5)
    expect(q.vel[axis] * sign).toBeGreaterThan(0.95 * most)
    expect(speed(q)).toBeLessThanOrEqual(most)
    expect(headUp(q)).toBeGreaterThan(Math.cos(k.lean) - 0.01)
    Object.assign(q, { pitch: 0, yaw: 0, throttling: 0 })
    fly(q, 3)
    expect(speed(q)).toBeLessThan(0.3)
  }
  const turned = Object.assign(hovering(), { roll: 1 })
  fly(turned, 1)
  expect(turned.heading!).toBeCloseTo(k.turn, 1)
  expect(speed(turned)).toBeLessThan(0.01)
})

test('the button gives him all the thrust and blends him into original mode at flying speed', () => {
  const p = hovering()
  switchMode(p, f)
  expect(p.throttle).toBe(1)
  fly(p, 0.5)
  expect(speed(p)).toBeGreaterThan(2 * k.ahead)
  fly(p, k.launch.seconds)
  expect(p.hover).toBe(0)
  expect(speed(p)).toBeGreaterThan(4 * k.ahead)
  expect(-rotate(p.rot, [0, 0, -1])[2]).toBeGreaterThan(0.8) // head first
  expect(p.pos[1]).toBeGreaterThan(400)
})

test('original mode is flight3d\'s own flying to the last bit: the jetpack flies as the same plane with no hover does', () => {
  const none = structuredClone(f)
  delete none.planes.jetpack.hover
  const start = { vel: [0, 0, -35], throttle: 0.7 }
  const a = at('jetpack', 416, structuredClone(start)), b = at('jetpack', 416, structuredClone(start))
  Object.assign(a, { hovering: false, hover: 0, heading: 1 })
  for (let i = 0; i < 900; i++) {
    const stick = { throttling: i < 60 ? 1 : i > 700 ? -1 : 0, pitch: i % 300 < 60 ? 0.6 : 0, roll: i % 200 > 150 ? -1 : 0, yaw: i % 170 > 140 ? 0.5 : 0 }
    step(Object.assign(a, stick), f, DT)
    step(Object.assign(b, stick), none, DT)
  }
  for (const key of ['pos', 'rot', 'vel', 'spin', 'throttle', 'aileron', 'elevator', 'rudder'] as const) expect(a[key]).toEqual(b[key])
})

test('the button brings him back to a still, upright hover from a fast roll and dive, and a press at any moment moves nothing of him at once', () => {
  const p = hovering(3000)
  switchMode(p, f)
  Object.assign(p, { roll: 1 })
  fly(p, 8)
  Object.assign(p, { roll: 0 })
  expect(speed(p)).toBeGreaterThan(60)
  switchMode(p, f)
  fly(p, 8)
  expect(speed(p)).toBeLessThan(0.5)
  expect(headUp(p)).toBeGreaterThan(0.99)

  // pressed every 0.4 s, the blend turned round part way each time
  const q = hovering(3000)
  for (let i = 0; i < 600; i++) {
    if (i % 24 === 0) {
      const was = structuredClone({ pos: q.pos, rot: q.rot, vel: q.vel, spin: q.spin, hover: q.hover })
      switchMode(q, f)
      expect({ pos: q.pos, rot: q.rot, vel: q.vel, spin: q.spin, hover: q.hover }).toEqual(was)
    }
    const vel = q.vel
    step(q, f, DT)
    expect(Math.hypot(...q.vel.map((v, j) => v - vel[j])) / DT).toBeLessThan(k.brake + 30)
    expect(q.pos.every(Number.isFinite)).toBe(true)
  }
})

test('coming down in hover he lands on his feet and stands, asked up he lifts off, and launched from standing he clears the ground; dropped on it fast he crashes', () => {
  const flat = () => 0
  const p = Object.assign(hovering(6), { throttling: -1 })
  fly(p, 4, flat)
  expect(p).toMatchObject({ crashed: false, hovering: true })
  expect(p.pos[1]).toBeCloseTo(k.stand, 6)
  Object.assign(p, { throttling: 0, pitch: -1 })
  fly(p, 1, flat)
  expect(speed(p)).toBeLessThan(0.01) // his feet are down: he stands
  Object.assign(p, { throttling: 1, pitch: 0 })
  fly(p, 1, flat)
  expect(p.pos[1]).toBeGreaterThan(k.stand + 1)

  const up = hovering(k.stand)
  switchMode(up, f)
  fly(up, k.launch.seconds, flat)
  expect(up.crashed).toBe(false)
  expect(up.pos[1]).toBeGreaterThan(10)

  const dropped = Object.assign(hovering(20), { vel: [0, -60, 0] })
  fly(dropped, 1, flat)
  expect(dropped.crashed).toBe(true)
})

test('he looks level ahead in hover and along his nose in original mode', () => {
  const p = hovering()
  expect(rotate(sightOf(p), [0, 0, -1])[2]).toBeCloseTo(-1, 9)
  expect(sightOf({ ...p, hover: 0 })).toBe(p.rot)
})

test('a plane with no hover has no button', () => {
  const p = at('p51d', 400, { vel: [0, 0, -120] })
  const was = structuredClone(p)
  switchMode(p, f)
  readyHover(p, f, 1)
  expect(p).toEqual(was)
})
