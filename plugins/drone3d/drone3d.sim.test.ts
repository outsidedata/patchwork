// drone3d in the open air, on a scene this test writes, its one drone flown through the sticks' own acts:
// the attitude it holds, its turning with no throttle, Betaflight's rates, the throttle's middle, the way it
// goes when it is tipped, and the top speed a measured drone reached, from its own weight and thrust.
import { expect, test } from 'vitest'
import { boot, type Row, type Scene } from '#engine/engine.ts'
import { fly, ratesOf, sticks, thrustOf, type Drone } from './drone3d.sim.ts'

const DT = 1 / 60
const rate = { center: 180, max: 700, expo: 0.5 }
const racer: Drone = {
  mass: 0.768, thrust: 60, motor: 0.039, drag: { rotor: [0.3, 0.15, 0.3], air: 0.022 }, turning: [1115, 85, 937],
  rates: { pitch: rate, yaw: rate, roll: rate }, radius: 0.15, bounce: 0.3, scrape: 0.2, crash: 6, camera: 30, eye: [0, 0.03, -0.08], cg: [0, 0.03, 0],
}
const air = (k: Drone = racer) => {
  const scene: Scene = {
    world: { drone3d: { gravity: 9.81, drones: { racer: k, heavy: { ...k, mass: 2 * k.mass } } } },
    prefabs: { engine: { dt: DT }, drone: { drone: 'racer', pos: [0, 0, 0], rot: [0, 0, 0, 1], vel: [0, 0, 0], spin: [0, 0, 0], thrust: 9.81 * k.mass / k.thrust, throttle: 0, yaw: 0, pitch: 0, roll: 0, crashed: false } },
    actors: [{ is: 'drone' }],
    plugins: [],
  }
  const truth = boot(scene, { drone: { tick: (me, dt, w) => fly(me, w, dt), acts: sticks } })
  const row = truth.rows.find(r => r.kind === 'drone') as Row
  const act = (name: 'left' | 'right', x: number, y: number) => sticks[name](row, undefined as never, 0, x, y)
  return { d: row.data, act, run: (seconds: number) => { for (let i = 0; i < Math.round(seconds / DT); i++) truth.step(DT) } }
}
const deg = (r: number) => (r * 180) / Math.PI

test('the right stick forward puts the nose down, let go it stays there, and the drone goes the way it is tipped', () => {
  const { d, act, run } = air()
  act('right', 0, -0.5)
  run(0.2)
  act('right', 0, 0)
  run(0.5)
  const held = [...d.rot]
  expect(held[0]).toBeLessThan(-0.1)
  run(1)
  d.rot.forEach((v: number, i: number) => expect(v).toBeCloseTo(held[i], 4))
  expect(d.vel[2]).toBeLessThan(-3)
  expect(d.vel[0]).toBeCloseTo(0, 6)
})

test('with no throttle it turns exactly as it does at full', () => {
  const turn = (throttle: number) => {
    const { d, act, run } = air()
    act('left', 0, -throttle)
    run(1)
    act('right', 1, 0)
    return Array.from({ length: 30 }, () => { run(DT); return d.spin[2] })
  }
  expect(turn(-1)).toEqual(turn(1))
})

test('full stick turns it at the top rate its numbers give, and yaw is the slowest to get there', () => {
  const steps = (act: 'left' | 'right', x: number, y: number, axis: number) => {
    const a = air()
    a.act(act, x, y)
    let n = 0
    while (Math.abs(deg(a.d.spin[axis])) < 0.9 * rate.max) { a.run(DT); n++ }
    a.run(1)
    expect(deg(a.d.spin[axis])).toBeCloseTo(-rate.max, 1)
    return n
  }
  const roll = steps('right', 1, 0, 2), pitch = steps('right', 0, -1, 0), yaw = steps('left', 1, 0, 1)
  expect(yaw).toBeGreaterThan(roll)
  expect(yaw).toBeGreaterThan(pitch)
})

test('the rates are Betaflight\'s: its defaults at half stick and at full, either way', () => {
  const own = { center: 70, max: 670, expo: 0 }
  expect(ratesOf(own, 0.5)).toBeCloseTo(35 + 600 * 0.25, 9)
  expect(ratesOf(own, -1)).toBeCloseTo(-670, 9)
  expect(ratesOf({ center: 180, max: 950, expo: 0.7 }, 0.5)).toBeCloseTo(90 + 770 * 0.5 * (0.7 * 0.5 ** 5 + 0.3 * 0.5), 9)
})

test('the throttle at its middle holds it up, at the bottom gives nothing and at the top everything', () => {
  const { d, run } = air()
  run(5)
  expect(d.pos[1]).toBeCloseTo(0, 6)
  expect(thrustOf(racer, 9.81, -1)).toBe(0)
  expect(thrustOf(racer, 9.81, 1)).toBeCloseTo(1, 12)
})

test('given another drone\'s name in the air it flies by that one\'s numbers from then on', () => {
  const { d, act, run } = air()
  act('left', 0, -1)
  const gained = () => { const was = d.vel[1]; run(DT); return d.vel[1] - was }
  run(0.5)
  d.vel = [0, 0, 0]
  const light = gained()
  d.drone = 'heavy'
  d.vel = [0, 0, 0]
  // Twice the weight on the same thrust.
  expect((gained() / DT + 9.81) / (light / DT + 9.81)).toBeCloseTo(0.5, 3)
})

test('with the measured drone\'s weight and thrust it tops out at the 131 km/h it was measured at', () => {
  // Flat out and level: tipped until the share of the thrust that points up holds it.
  const k = { ...racer, mass: 0.75, thrust: 5 * 0.75 * 9.81 }
  let best = 0
  for (let tip = 60; tip < 90; tip += 0.5) {
    const { d, act, run } = air(k)
    const a = (-tip * Math.PI) / 360
    d.rot = [Math.sin(a), 0, 0, Math.cos(a)]
    act('left', 0, -1)
    run(20)
    if (d.vel[1] >= 0) best = Math.max(best, -d.vel[2] * 3.6)
  }
  expect(best).toBeGreaterThan(125)
  expect(best).toBeLessThan(137)
})
