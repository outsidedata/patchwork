// An FPV plane flown by its row and the drone's sticks, a flying wing with no rudder and a plane with one, each with a real one's
// numbers: level at its cruise, its top speed and its stall as they are published, a glide, a banked turn, the rudder, and a crash.
import { beforeAll, describe, expect, test } from 'vitest'
import type { Row, W } from '#engine/engine.ts'
import { prepare } from '#addons/scenemanager/scenemanager.addon.ts'
import { launched, type Plane } from './drone3d.plane.ts'
import { fly, turned } from './drone3d.sim.ts'

const DT = 1 / 60
const hits = { radius: 0.2, bounce: 0.1, scrape: 0.008, crash: 5, camera: 0, eye: [0, 0.03, -0.2], cg: [0, 0, 0] }
const none = { center: 0, max: 0, expo: 0 }
const planes: Record<string, Plane> = {
  wing: {
    mass: 1.13, thrust: 13.5, motor: 0.1, pitchSpeed: 48.4, cruise: 20.8, wing: { area: 0.18, lift: 4, stall: 17.5 }, drag: { body: 0.0236, lift: 0.108, side: 0.23 },
    rates: { pitch: { center: 60, max: 100, expo: 0 }, yaw: none, roll: { center: 200, max: 360, expo: 0.3 } }, turning: [12, 8, 42], steady: 4, ...hits,
  },
  tailed: {
    mass: 1.45, thrust: 8.44, motor: 0.1, pitchSpeed: 30, cruise: 12.5, wing: { area: 0.265, lift: 4.95, stall: 13.7 }, drag: { body: 0.063, lift: 0.048, side: 0.98 },
    rates: { pitch: { center: 60, max: 110, expo: 0 }, yaw: { center: 40, max: 70, expo: 0 }, roll: { center: 150, max: 300, expo: 0.3 } }, turning: [10, 6, 25], steady: 4, ...hits,
  },
}
const world: Record<string, any> = {
  drone3d: { modeling: 'realistic', gravity: 9.81, mods: { meets: ['shapes3d'] }, drones: {}, planes },
  shapes3d: { kinds: { floor: { shape: { box: { size: [4000, 2, 4000] } } } } },
}
const floor = { id: 1, kind: 'floor', data: { pos: [0, -2, 0], yaw: 0 } }
const w = { world, all: (k: string) => (k === 'floor' ? [floor] : []), get: () => floor, find: () => floor } as unknown as W
beforeAll(() => prepare({} as never, [], world))

type Flown = Row['data']
const HIGH = 200
/** In the air at its cruise, heading −Z. */
function air(drone: string, start: Flown = {}) {
  const me = { id: 3, kind: 'player', data: { drone, pos: [0, HIGH, 0], spin: [0, 0, 0], throttle: 0, yaw: 0, pitch: 0, roll: 0, crashed: false, flight: null, ...launched(planes[drone], 9.81, Math.PI), ...start } } as unknown as Row
  const run = (seconds: number, each?: (d: Flown) => void) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) { each?.(me.data); fly(me, w, DT) }
    return me.data
  }
  return { d: me.data, run }
}
const kmh = ({ vel }: Flown) => Math.hypot(...(vel as number[])) * 3.6
/** How far its nose is up and its right side down, °. */
const nose = ({ rot }: Flown) => (Math.asin(turned(rot, [0, 0, -1])[1]) * 180) / Math.PI
const bank = ({ rot }: Flown) => (Math.asin(-turned(rot, [1, 0, 0])[1]) * 180) / Math.PI
const stick = (x: number) => Math.max(-1, Math.min(1, x))
/** A pilot who holds its height with the right stick. */
const level = (d: Flown) => { d.pitch = -stick((HIGH - d.pos[1]) * 0.05 - d.vel[1] * 0.15) }

// The published speeds, km/h: the AR Wing Pro's and a Bixler 2's.
describe.each([['wing', 75, 130, 30, 35], ['tailed', 45, 64, 28, 34]])('%s', (name, cruise, top, stallsFrom, stallsTo) => {
  test('hands off it holds its height at its cruise speed', () => {
    const { d, run } = air(name)
    run(20)
    expect(Math.abs(d.pos[1] - HIGH)).toBeLessThan(1)
    expect(kmh(d)).toBeCloseTo(cruise, -0.5)
  })

  test('at full throttle it is as fast as the real one', () => {
    const { d, run } = air(name, { throttle: 1 })
    run(40, level)
    expect(Math.abs(d.pos[1] - HIGH)).toBeLessThan(5)
    expect(Math.abs(kmh(d) - top)).toBeLessThan(4)
  })

  test('held level with no throttle it stalls as slow as the real one, its nose drops with the stick still back, and with speed it flies again', () => {
    const { d, run } = air(name, { throttle: -1 })
    let slowest = Infinity
    run(25, d => { if (slowest === Infinity && d.vel[1] < -1.5) slowest = kmh(d); level(d) })
    expect(slowest).toBeGreaterThan(stallsFrom)
    expect(slowest).toBeLessThan(stallsTo)

    const pulled = air(name, { throttle: -1, pitch: -0.5 })
    let up = -90, down = 90
    pulled.run(8, d => { up = Math.max(up, nose(d)); if (up > 20) down = Math.min(down, nose(d)) })
    expect(up).toBeGreaterThan(20)
    expect(down).toBeLessThan(0)
    Object.assign(pulled.d, { pitch: 0, throttle: 0.5 })
    pulled.run(10, d => { d.pitch = -stick((5 - nose(d)) * 0.05) })
    expect(pulled.d.vel[1]).toBeGreaterThan(-0.5)
    expect(kmh(pulled.d)).toBeGreaterThan(stallsTo)
  })

  test('with its motor off it glides, many metres along for each it comes down', () => {
    const { d, run } = air(name, { throttle: -1 })
    run(20)
    const from = [...d.pos]
    run(5)
    const down = from[1] - d.pos[1], along = Math.hypot(d.pos[0] - from[0], d.pos[2] - from[2])
    expect(down).toBeGreaterThan(1)
    expect(along / down).toBeGreaterThan(5)
  })

  test('banked and pulled, it comes round the way it is banked', () => {
    for (const way of [1, -1]) {
      const { d, run } = air(name, { throttle: 0.4 })
      run(3, d => { d.roll = stick((way * 45 - bank(d)) * 0.03); d.pitch = -0.35 })
      expect(d.vel[0] * way).toBeGreaterThan(5)
      expect(d.pos[1]).toBeGreaterThan(HIGH - 10)
    }
  })

  test('its sticks turn it less the slower it flies', () => {
    const rolled = (share: number) => {
      const { d, run } = air(name, { roll: 1, vel: [0, 0, -planes[name].cruise * share] })
      return -run(0.25).spin[2]
    }
    expect(rolled(0.5)).toBeLessThan(0.7 * rolled(1))
  })

  test('flown into the ground it crashes, its motor stops, and it lies there', () => {
    const { d, run } = air(name, { pos: [0, 10, 0], pitch: 0.6 })
    run(6, d => { if (nose(d) < -30) d.pitch = 0 })
    expect(d.crashed).toBe(true)
    expect(d.thrust).toBe(0)
    expect(d.pos[1]).toBeLessThan(1)
  })
})

test('the yaw stick swings the nose of the one with a rudder and does nothing to the one without', () => {
  const swung = (name: string) => {
    const { d, run } = air(name, { yaw: 1 })
    run(3)
    return d.vel[0]
  }
  expect(swung('tailed')).toBeGreaterThan(3)
  expect(Math.abs(swung('wing'))).toBeLessThan(1e-6)
})
