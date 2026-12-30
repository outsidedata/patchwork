// flight3d's autopilot, a jet flown offline from level flight at 3000 m, north, with goals on its row.
import { expect, test } from 'vitest'
import { airframeOf, densityAt, fromAttitude, rotate, step, type Aero, type Flight, type Plane } from './flight3d.sim.ts'
import { press, type Envelope, type Goals } from './flight3d.autopilot.ts'

const DT = 1 / 60, DEG = 180 / Math.PI
const airframe = {
  structureMass: 8802, maxThrust: 467000, propSpeed: 0, throttleRate: 1, wingArea: 27.87, span: 9.96, incidence: 0.006775,
  clAlpha: 5.7, clPostStall: 1.1, alphaStall: 0.35, stallBlend: 0.08, cd0: 0.05829, oswald: 0.8, cdFlatPlate: 1.2, brakeCd: 0.08,
  cyBeta: -0.8, clDeltaA: 0.03789, clP: -0.3, cm0: 0, cmAlpha: -2.2, cmQ: -30, cmDeltaE: 0.7768, cnBeta: 0.1, cnR: -0.25, cnDeltaR: 0.06,
  maxAileron: 0.43, maxElevator: 0.42, maxRudder: 0.52, aileronRate: 3, elevatorRate: 3, rudderRate: 3,
  rGyrRoll: 0.91, rGyrPitch: 2.09, rGyrYaw: 2.27, engineTorque: 0, engineInertia: 0, engineSpin: 0,
}
const GENTLE: Envelope = { pitch: 50, roll: 30, throttle: 100, g: 4 }

/** The jet flown `seconds` at `goals` in `envelope`, with `stick` the pilot's and `built` in place of its own airframe's. */
function flown(goals: Goals | undefined, envelope: Envelope, seconds: number, { speed = 400, built = {}, stick = {} as Partial<Plane> } = {}) {
  const f = {
    gravity: 9.81, air: { density: 1.225, scaleHeight: 8500, calm: 0.5 }, materials: { engineDensity: 40, wingDensity: 10, structureDrag: 0.00005 },
    planes: { jet: { airframe: { ...airframe, ...built }, gear: { retract: 0 }, look: {}, engines: [], tips: [], autopilot: envelope } },
    overspeed: 1.05, sweep: 1, parts: {},
  } as unknown as Flight
  const t = airframeOf(f, 'jet')
  const aoa = (t.mass * f.gravity) / (0.5 * densityAt(f.air, 3000) * speed * speed * t.wingArea * t.clAlpha) - t.incidence
  const p: Plane = {
    type: 'jet', pos: [0, 3000, 0], rot: fromAttitude(0, aoa), vel: [0, 0, -speed], spin: [0, 0, 0], aileron: 0, elevator: (-t.cmAlpha * aoa) / t.cmDeltaE, rudder: 0,
    pitch: 0, roll: 0, yaw: 0, throttle: 0.6, throttling: 0, airbrake: 0, gear: 0, gearDown: false, crashed: false, broken: [], autopilot: goals, ...stick,
  }
  const most = { g: 0, pitch: 0, roll: 0, throttle: 0, bank: 0, climb: 0 }
  for (let i = 0; i < seconds / DT; i++) {
    const a = step(p, f, DT) as Aero, up = rotate(p.rot, [0, 1, 0]), right = rotate(p.rot, [1, 0, 0])
    most.g = Math.max(most.g, (a.force[0] * up[0] + (a.force[1] + a.weight) * up[1] + a.force[2] * up[2]) / a.weight)
    most.pitch = Math.max(most.pitch, (Math.abs(p.elevator) / t.maxElevator) * 100)
    most.roll = Math.max(most.roll, (Math.abs(p.aileron) / t.maxAileron) * 100)
    most.throttle = Math.max(most.throttle, p.throttle * 100)
    most.bank = Math.max(most.bank, Math.abs(Math.atan2(-right[1], up[1])) * DEG)
    most.climb = Math.max(most.climb, Math.asin(p.vel[1] / Math.hypot(...p.vel)) * DEG)
  }
  const nose = rotate(p.rot, [0, 0, -1])
  return { p, most, altitude: p.pos[1], heading: Math.atan2(nose[0], -nose[2]) * DEG, speed: Math.hypot(...p.vel) }
}

test('it flies to an altitude, a heading and a speed, in every combination, and stays there', () => {
  const all = { altitude: 4000, heading: 120, speed: 300 }
  for (const names of [['altitude'], ['heading'], ['speed'], ['altitude', 'heading'], ['altitude', 'speed'], ['heading', 'speed'], ['altitude', 'heading', 'speed']] as (keyof Goals)[][]) {
    const goals = Object.fromEntries(names.map(n => [n, all[n]])) as Goals
    for (const seconds of [90, 120]) {
      const end = flown(goals, GENTLE, seconds)
      for (const n of names) expect(Math.abs(end[n] - all[n]), `${n} of ${names} at ${seconds} s`).toBeLessThan(1)
    }
  }
})

test('what is not set is left to the pilot', () => {
  const stick = { pitch: 0.1, roll: 0.05, throttling: -0.1 }
  const [pilots, speed, altitude, heading] = [undefined, { speed: 300 }, { altitude: 4000 }, { heading: 120 }].map(goals => flown(goals, GENTLE, 2, { stick }).p)
  expect([speed.elevator, speed.aileron]).toEqual([pilots.elevator, pilots.aileron])
  expect([altitude.aileron, altitude.throttle]).toEqual([pilots.aileron, pilots.throttle])
  expect(heading.throttle).toBe(pilots.throttle)
})

test('a press has it fly to the altitude, heading or speed it had then, and a second press takes that off', () => {
  const names: (keyof Goals)[] = ['speed', 'altitude', 'heading']
  const { p } = flown(undefined, GENTLE, 3, { stick: { pitch: 0.1, roll: 0.05 } }), [x, y, z] = p.vel
  const had = { altitude: p.pos[1], heading: Math.atan2(x, -z) * DEG, speed: Math.hypot(x, y, z) }
  for (const n of names) press(p, n)
  const end = flown(undefined, GENTLE, 90, { stick: { ...p, pitch: 0, roll: 0 } })
  for (const n of names) expect(Math.abs(end[n] - had[n]), n).toBeLessThan(1)
  press(p, 'altitude')
  expect(Object.keys(p.autopilot!)).toEqual(['speed', 'heading'])
})

test('no control passes its percentage, and lower percentages bank and climb more gently', () => {
  const [gentle, hard] = [{ pitch: 30, roll: 10, throttle: 70, g: 9 }, { pitch: 80, roll: 60, throttle: 100, g: 9 }].map(envelope => {
    const { most } = flown({ altitude: 6000, heading: 170, speed: 420 }, envelope, 60)
    for (const k of ['pitch', 'roll', 'throttle'] as const) expect(most[k], k).toBeLessThanOrEqual(envelope[k] + 1e-9)
    return most
  })
  expect(gentle.bank).toBeLessThan(hard.bank)
  expect(gentle.climb).toBeLessThan(hard.climb)
})

test('it pulls to the G limit and backs off there, at 10 or at 30, with that number alone changed', () => {
  const able = { structureMass: 1000, span: 20, maxElevator: 1.2 } // light, on long wings, with the elevator for more than 30 G
  for (const g of [10, 30]) {
    const { most } = flown({ heading: 180 }, { pitch: 100, roll: 100, throttle: 100, g }, 20, { speed: 600, built: able })
    expect(most.g / g).toBeGreaterThan(0.9)
    expect(most.g / g).toBeLessThan(1.03)
  }
})

test('it flies a route through each point at that point\'s height, and then holds the heading and the altitude it had', () => {
  const route = [[4000, 3300, -8000], [4000, 3000, -16000]]
  const part = flown({ speed: 400, route }, { ...GENTLE, arrive: 300 }, 20)
  expect(part.p.pos[0]).toBeGreaterThan(1000)
  expect(part.altitude).toBeGreaterThan(3100)
  const { p, altitude } = flown({ speed: 400, route }, { ...GENTLE, arrive: 300 }, 52)
  expect(p.autopilot).toMatchObject({ speed: 400, altitude: 3000 })
  expect(p.autopilot!.route).toBeUndefined()
  expect(p.pos[2]).toBeLessThan(-16000)
  expect(Math.abs(altitude - 3000)).toBeLessThan(30)
})
