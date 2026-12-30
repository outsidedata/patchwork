// Realistic modeling, a 5 inch 6S drone of the ready parts flown by its row over a floor of shapes3d's: what its battery, its
// propellers, the air and the ground do to it, what changing a part does, and every mode.
import { beforeAll, expect, test } from 'vitest'
import type { Row, W } from '#engine/engine.ts'
import { prepare } from '#addons/scenemanager/scenemanager.addon.ts'
import { built } from './drone3d.build.ts'
import type { Tune } from './drone3d.controller.ts'
import { fly } from './drone3d.sim.ts'

const DT = 1 / 60
const rate = { center: 180, max: 700, expo: 0.5 }
const tune: Tune = {
  pitch: { p: 47, i: 84, d: 34, f: 125 }, yaw: { p: 45, i: 80, d: 0, f: 120 }, roll: { p: 45, i: 80, d: 30, f: 120 },
  relax: 15, antigravity: 80, tpa: { rate: 65, breakpoint: 1350 }, linear: 0, sag: 0, idle: 5.5, limit: 100, filters: { gyro: 250, dterm: 75, stick: 30, rpm: true },
  angle: { strength: 50, limit: 60 }, horizon: 75, trainer: 20, hold: { climb: 5, deadband: 20 }, rescue: { height: 30, speed: 10 }, launch: { throttle: 20, angle: 45 }, turtle: 36,
}
const build = {
  frame: 'racer_5inch', motor: '2207_1950', prop: '5.1x4.3x3', battery: 'lipo_6s_1100', esc: '45a', carries: 0.06, watts: 8,
  throttle: { hover: 0.5 }, rates: { type: 'actual', pitch: rate, yaw: rate, roll: rate }, tune,
}
const world: Record<string, any> = {
  drone3d: { modeling: 'realistic', gravity: 9.81, mods: { meets: ['shapes3d'] }, drones: {} },
  shapes3d: { kinds: { floor: { shape: { box: { size: [2000, 2, 2000] } } } } },
}
const floor = { id: 1, kind: 'floor', data: { pos: [0, -2, 0], yaw: 0 } }
const w = { world, all: (k: string) => (k === 'floor' ? [floor] : []), get: () => floor, find: () => floor } as unknown as W
beforeAll(() => prepare({} as never, [], world))

type Flown = Row['data']
function air(start: Flown = {}, change: Partial<typeof build> = {}) {
  world.drone3d.drones.it = { bounce: 0.3, crash: 6, build: { ...build, ...change } }
  const me = { id: 3, kind: 'player', data: { drone: 'it', mode: 'acro', pos: [0, 50, 0], rot: [0, 0, 0, 1], vel: [0, 0, 0], spin: [0, 0, 0], thrust: 0, throttle: 0, yaw: 0, pitch: 0, roll: 0, crashed: false, flight: null, ...start } } as unknown as Row
  const run = (seconds: number, each?: (d: Flown) => void) => {
    for (let i = 0; i < Math.round(seconds / DT); i++) { fly(me, w, DT); each?.(me.data) }
    return me.data
  }
  return { d: me.data, run }
}
/** 1 upright, 0 on its side, −1 on its back. */
const upright = ({ rot: [x, , z] }: Flown) => 1 - 2 * (x * x + z * z)
const BACK = [0, 0, 1, 0]

test('with the throttle at its middle it holds its height, and full stick turns it at the top rate its numbers give', () => {
  const { d, run } = air()
  run(2)
  expect(Math.abs(d.pos[1] - 50)).toBeLessThan(0.3)
  d.roll = 1
  run(0.4)
  expect((-d.spin[2] * 180) / Math.PI).toBeCloseTo(700, -1.5)
  d.roll = 0
  run(0.4)
  expect(Math.abs(d.spin[2])).toBeLessThan(0.1)
})

test('a punch sags the battery and it comes back; a nearly empty one climbs slower; an empty one cannot hold the drone up', () => {
  const climb = (charge: number) => {
    const { d, run } = air()
    run(DT)
    d.flight.charge = charge
    d.throttle = 1
    run(1.5)
    return d
  }
  const { d, run } = air()
  const before = run(0.5).flight.cell
  d.throttle = 1
  const at = run(0.2).flight.cell, held = run(2).flight.cell
  d.throttle = 0
  const after = run(3).flight.cell
  expect(at).toBeLessThan(before - 0.2)
  expect(held).toBeLessThan(at)
  expect(after).toBeGreaterThan(held + 0.3)
  expect(climb(0.1).vel[1]).toBeLessThan(0.93 * climb(1).vel[1])

  const out = air({ mode: 'altitude' })
  out.run(DT)
  out.d.flight.charge = 0.002
  out.run(25)
  expect(out.d.flight.low).toBe(true)
  expect(out.d.pos[1]).toBeLessThan(1)
})

test('another motor, propeller and battery each change how it flies', () => {
  const punch = (change: Partial<typeof build>) => {
    const { d, run } = air({ throttle: 1 }, change)
    run(1)
    return { climb: d.vel[1], amps: d.flight.amps, cell: d.flight.cell, used: d.flight.used }
  }
  const [plain, faster, steeper] = [{}, { motor: '2207_2150' }, { prop: '5.1x5x3' }].map(punch)
  expect(faster.climb).toBeGreaterThan(plain.climb)
  expect(faster.used).toBeGreaterThan(plain.used)
  expect(steeper.amps).toBeGreaterThan(plain.amps)
  // Straight up at full throttle until it goes no faster.
  const top = (prop: string) => air({ throttle: 1 }, { prop }).run(4).vel[1]
  expect(top('5.1x5x3')).toBeGreaterThan(top('5.1x3.6x3'))

  // How long a battery holds the drone up, and how far a punch pulls its cells down.
  const lasting = (change: Partial<typeof build>) => {
    const { d, run } = air({ mode: 'altitude' }, change)
    run(10)
    const minutes = (0.8 * 10) / 60 / (1 - d.flight.charge)
    return { minutes, sagged: punch(change).cell, mass: built(world, 'it').mass }
  }
  const [small, large] = ['lipo_6s_1100', 'lipo_6s_5600'].map(battery => lasting({ battery }))
  expect(large.mass).toBeGreaterThan(small.mass)
  expect(large.minutes).toBeGreaterThan(small.minutes)
  expect(large.sagged).toBeGreaterThan(small.sagged)
  const [lipo, ion] = ['lipo_4s_1500', 'liion_4s_3400'].map(battery => lasting({ motor: '2207_2550', battery }))
  expect(ion.minutes).toBeGreaterThan(lipo.minutes)
  expect(ion.sagged).toBeLessThan(lipo.sagged)
})

test('it shakes falling back into its own air, rises near the ground, and a wind carries it', () => {
  // How much it turns, °/s, caught after a fall and after as long a climb.
  const shaken = (throttle: number) => {
    const { run } = air({ throttle })
    run(2.5)
    let sum = 0, n = 0
    run(0.8, d => { d.throttle = 0; sum += d.spin[0] ** 2 + d.spin[2] ** 2; n++ })
    return (Math.sqrt(sum / n) * 180) / Math.PI
  }
  expect(shaken(-0.9)).toBeGreaterThan(5 * shaken(0.2))
  expect(air({ pos: [0, 0.08, 0] }).run(0.5).pos[1] - 0.08).toBeGreaterThan(3 * Math.abs(air().run(0.5).pos[1] - 50))
  world.drone3d.air = { temperature: 20, wind: [6, 0], gusts: 0, turbulence: 0, propwash: 1 }
  const blown = air().run(3)
  delete world.drone3d.air
  expect(blown.pos[0]).toBeGreaterThan(1)
})

test('it lands and lies still, a hard edge-on hit chips a propeller, and with one chipped it climbs slower and shakes', () => {
  const down = air({ pos: [0, 0.5, 0], throttle: -1 }).run(3)
  expect(down.crashed).toBe(false)
  expect(Math.hypot(...down.vel)).toBeLessThan(0.05)
  expect(upright(down)).toBeGreaterThan(0.99)
  expect(down.flight.motors.map((m: { prop: number }) => m.prop)).toEqual([1, 1, 1, 1])

  // Rolled on its right side, coming down on two propellers' edges.
  const hit = air({ pos: [0, 0.35, 0], rot: [0, 0, -Math.SQRT1_2, Math.SQRT1_2], vel: [0, -3.5, 0], throttle: -1 }).run(0.2)
  const left = hit.flight.motors.map((m: { prop: number }) => m.prop)
  expect(Math.min(left[0], left[3])).toBeLessThan(1)
  expect([left[1], left[2]]).toEqual([1, 1])

  const chipped = (prop: number) => {
    const { d, run } = air()
    run(DT)
    d.flight.motors[0].prop = prop
    d.throttle = 0.6
    let shake = 0
    run(1, () => { shake += Math.abs(d.spin[0]) + Math.abs(d.spin[2]) })
    return { climb: d.vel[1], shake }
  }
  expect(chipped(0.5).climb).toBeLessThan(chipped(1).climb)
  expect(chipped(0.5).shake).toBeGreaterThan(2 * chipped(1).shake)
})

// ---------------------------------------------------------------- the modes

const TIPPED = [0.38, 0.05, 0.19, Math.sqrt(1 - 0.38 ** 2 - 0.05 ** 2 - 0.19 ** 2)]

test('angle and horizon level it when the sticks are let go, and horizon still flips at full stick', () => {
  for (const mode of ['angle', 'horizon']) expect(upright(air({ mode, rot: TIPPED }).run(2.5))).toBeGreaterThan(0.999)
  const least = (mode: string) => {
    let low = 1
    air({ mode, roll: 1 }).run(1.5, d => { low = Math.min(low, upright(d)) })
    return low
  }
  expect((Math.acos(least('angle')) * 180) / Math.PI).toBeCloseTo(60, -1)
  expect(least('horizon')).toBeLessThan(-0.9)
  // Trainer turns as acro does, and stops at its limit.
  expect((Math.acos(least('trainer')) * 180) / Math.PI).toBeCloseTo(20, -0.5)
})

test('altitude holds its height while it flies along, position and cinema stop it and hold its place', () => {
  const along = air({ mode: 'altitude', pitch: 0.3 }).run(5)
  expect(Math.abs(along.pos[1] - 50)).toBeLessThan(0.3)
  expect(along.vel[2]).toBeLessThan(-5)
  for (const mode of ['position', 'cinema']) {
    const { d, run } = air({ mode, vel: [6, 0, 0] })
    run(8)
    expect(Math.hypot(d.pos[0], d.pos[1] - 50, d.pos[2])).toBeLessThan(0.3)
    d.throttle = 1
    run(2)
    expect(d.vel[1]).toBeCloseTo(5, 0)
  }
})

test('rescue climbs, flies home, lands there and stops its motors', () => {
  const { d, run } = air({ pos: [0, 0.05, 0] })
  run(DT)
  Object.assign(d, { pos: [40, 8, 30], mode: 'rescue' })
  let top = 0
  run(35, () => { top = Math.max(top, d.pos[1]) })
  expect(top).toBeGreaterThan(27)
  expect(Math.hypot(d.pos[0], d.pos[2])).toBeLessThan(3)
  expect(d.pos[1]).toBeLessThan(0.1)
  expect(Math.max(...d.flight.motors.map((m: { speed: number }) => Math.abs(m.speed)))).toBeLessThan(20)
  expect(d.crashed).toBe(false)
})

test('launch waits nose down where it stands, and goes when the throttle does', () => {
  const { d, run } = air({ pos: [0, 0.05, 0], mode: 'launch', throttle: -1 })
  run(2)
  expect(upright(d)).toBeCloseTo(Math.SQRT1_2, 1)
  expect(Math.hypot(d.pos[0], d.pos[2])).toBeLessThan(0.3)
  d.throttle = 0.8
  run(1)
  expect(d.vel[2]).toBeLessThan(-10)
  expect(d.pos[1]).toBeGreaterThan(1)
})

test('turtle flips it off its back, and in 3d it flies upside down', () => {
  const { d, run } = air({ pos: [0, 0.1, 0], rot: BACK, throttle: -1 })
  run(1)
  expect(upright(d)).toBeLessThan(-0.9)
  d.mode = 'turtle'
  d.roll = 1
  run(1.5, () => { if (upright(d) > 0.5) d.roll = 0 })
  expect(upright(d)).toBeGreaterThan(0.9)

  const over = air({ mode: '3d', rot: BACK, throttle: -0.7 }).run(2)
  expect(upright(over)).toBeLessThan(-0.99)
  expect(over.vel[1]).toBeGreaterThan(0)
})
