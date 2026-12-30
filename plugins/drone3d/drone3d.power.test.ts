// A drone's motors, propellers and battery against what makers and guides measured.
import { expect, test } from 'vitest'
import parts from './drone3d.parts.json' with { type: 'json' }
import { angles, drawing, drive, ohms, plug, pull, rest, sagging, warming, type Battery, type Motor, type Prop } from './drone3d.power.ts'

const esc = { amps: 60, ohms: 0.0025, brake: true, mass: 0 }

// A motor on a thrust stand, at a throttle and the volts it was given: rpm, amps, grams.
function stand(motor: Motor, prop: Prop, duty: number, volts: number) {
  const set = angles(prop)
  // What it pushes once the air it draws has settled.
  const blades = (w: number) => {
    let air = 5
    for (let i = 0; i < 60; i++) air += (drawing(prop, 1.19, pull(prop, set, 0, 1.19, w, 0, 0, air).thrust, 0, 0, air) - air) * 0.3
    return pull(prop, set, 0, 1.19, w, 0, 0, air)
  }
  let low = 0, high = (motor.kv * volts * Math.PI) / 30
  for (let i = 0; i < 24; i++) {
    const w = (low + high) / 2
    if (drive(motor, esc, duty, volts, w, 55).torque > blades(w).torque) low = w
    else high = w
  }
  return [(low * 30) / Math.PI, drive(motor, esc, duty, volts, low, 55).taken, (blades(low).thrust / 9.80665) * 1000]
}

test('its motors and propellers turn, draw and push as makers\' thrust tables say', () => {
  // Rows its constants were not fitted to: T-Motor's V2207 1950 and 1750, F1404 and Hobbywing's 2807.
  const rows: [keyof typeof parts.motors, keyof typeof parts.props, number, number, number[]][] = [
    ['2207_1950', '5.1x4.6x3', 0.5, 23.6, [19750, 9.5, 749]], ['2207_1950', '5.1x4.6x3', 1, 21.9, [30751, 44.1, 1799]],
    ['2207_1950', '5.1x5x3', 0.5, 23.6, [19504, 9.7, 750]], ['2207_1950', '5.1x5x3', 1, 21.9, [29890, 45.3, 1852]],
    ['2207_1750', '5.1x4.7x3', 0.5, 23.7, [18107, 6.8, 620]], ['2207_1750', '5.1x4.7x3', 1, 22.3, [29021, 36.6, 1681]],
    ['1404_2900', '3.5x2x3', 0.5, 16.8, [16954, 2, 137]], ['1404_2900', '3.5x2x3', 1, 16.7, [26739, 8.5, 350]],
    ['2807_1300', '7x4x3', 0.5, 24, [12747, 10.7, 966]], ['2807_1300', '7x4x3', 1, 24, [20611, 56.7, 2818]],
  ]
  const off = rows.map(([m, p, duty, volts, measured]) => stand(parts.motors[m], parts.props[p], duty, volts).map((v, i) => v / measured[i] - 1))
  const [rpm, amps, grams] = [0, 1, 2].map(i => Math.sqrt(off.reduce((s, o) => s + o[i] * o[i], 0) / off.length))
  expect(rpm).toBeLessThan(0.06)
  expect(amps).toBeLessThan(0.15)
  expect(grams).toBeLessThan(0.12)
})

test('a battery sags under a punch, sinks on while it is held, comes back after, and is empty once its capacity is gone', () => {
  const b: Battery = parts.batteries.lipo_6s_1300, cell = parts.kinds.lipo, dt = 1 / 60
  let charge = 1, sag = 0, warm = 35
  const flow = (amps: number, seconds: number) => {
    let volts = 0
    for (let t = 0; t < seconds; t += dt) {
      const ohm = ohms(b, charge, warm)
      volts = plug(b, cell, charge, sag, ohm, amps)
      sag = sagging(sag, ohm, amps, dt)
      warm = warming(b, warm, ohm, amps, 20, dt)
      charge -= (amps * dt) / 3600 / b.capacity
    }
    return volts
  }
  expect(plug(b, cell, 1, 0, ohms(b, 1, 35), 0)).toBeCloseTo(25.2, 6)
  const at = flow(165, dt), held = flow(165, 3), after = flow(1, 5)
  // The same pack in AIRMODE's document: 21.5 V after three seconds, 24.5 V five seconds later.
  expect(held).toBeLessThan(at)
  expect(Math.abs(held - 21.5)).toBeLessThan(0.7)
  expect(Math.abs(after - 24.5)).toBeLessThan(0.5)
  expect(ohms(b, 0.5, 0)).toBeGreaterThan(1.5 * ohms(b, 0.5, 30))
  flow(10, (charge * b.capacity * 3600) / 10 + 2)
  expect(rest(cell, charge)).toBeLessThan(cell.volts[0])
})
