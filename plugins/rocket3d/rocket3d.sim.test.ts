// rocket3d's flight: a small rocket stood on flat ground, launched and steered, and what a changed list of
// parts does to it.
import { expect, test } from 'vitest'
import { derive, fromAttitude, launch, partOf, ready, rotate, step, type Flying, type Placed, type Rockets } from './rocket3d.sim.ts'

const DT = 1 / 60
const parts: Placed[] = [
  { part: 'small_engine', at: [0, 0, 0] }, { part: 'small_tail_section', at: [0, 0, 0] }, { part: 'small_tank_long', at: [0, 1.2, 0] },
  { part: 'small_tank_short', at: [0, 6.2, 0] }, { part: 'small_nose_cone', at: [0, 8.2, 0] },
]
const R = (list = parts): Rockets => ({
  gravity: 9.81, throttleRate: 0.5, grip: 1, steer: { answer: 3, turn: 0.4, roll: 0.4 }, kinds: ['rocket'], rockets: { it: { parts: list } },
})
const standing = (w = R()) => { const p = {} as Flying; ready(p, w, 'it', [0, 0], 0, () => 0); return p }
const fly = (p: Flying, seconds: number, w = R()) => { for (let i = 0; i < seconds / DT; i++) step(p, w, DT, () => 0) }
const nose = (p: Flying) => rotate(p.rot, [0, 0, -1])

test('it stands until it is launched and its throttle is up, then goes straight up', () => {
  const p = standing()
  const stood = [...p.pos]
  p.throttling = 1
  fly(p, 3)
  expect(p.pos).toEqual(stood)
  launch(p)
  fly(p, 5)
  expect(p.pos[1]).toBeGreaterThan(stood[1] + 50)
  expect(Math.hypot(p.pos[0], p.pos[2])).toBeLessThan(0.1)
})

test('the stick turns it each way asked, it holds there when let go, and it flies the way it points', () => {
  const p = standing()
  launch(p)
  p.throttling = 1
  fly(p, 5)
  Object.assign(p, { rot: fromAttitude(0, 0), spin: [0, 0, 0], yaw: 1, pitch: 1 })
  fly(p, 1)
  Object.assign(p, { yaw: 0, pitch: 0 })
  fly(p, 2)
  const held = nose(p)
  expect(held[0]).toBeGreaterThan(0.1)
  expect(held[1]).toBeGreaterThan(0.1)
  fly(p, 5)
  nose(p).forEach((v, i) => expect(v).toBeCloseTo(held[i], 2))
  expect(p.vel.reduce((s, v, i) => s + v * held[i], 0) / Math.hypot(...p.vel)).toBeGreaterThan(0.98)
  p.roll = 1
  fly(p, 0.5)
  expect(p.spin[2]).toBeLessThan(0)
})

test('at full throttle it burns twice what it does at half, gets lighter by it, and has no push once its fuel is gone', () => {
  const weight = (p: Flying) => derive(R().rockets.it, R().steer, p.fuel).mass
  const [half, whole] = [0.5, 1].map(throttle => { const p = standing(); launch(p); p.throttle = throttle; fly(p, 5); return p })
  const held = standing().fuel.liquid, burned = held - whole.fuel.liquid
  expect(burned).toBeGreaterThan(0)
  expect(held - half.fuel.liquid).toBeCloseTo(burned / 2, 6)
  expect(weight(standing()) - weight(whole)).toBeCloseTo(burned, 6)
  fly(whole, 90)
  expect(whole.fuel.liquid).toBe(0)
  const climb = whole.vel[1]
  fly(whole, 1)
  expect(whole.vel[1]).toBeCloseTo(climb - 9.81, 4)
})

test('a booster alone goes up from launch with the throttle down, the throttle changes nothing, and it burns out', () => {
  const w = R([{ part: 'small_booster', at: [0, 0, 0] }]), [down, up] = [0, 1].map(throttling => {
    const p = standing(w)
    launch(p)
    p.throttling = throttling
    fly(p, 10, w)
    return p
  })
  expect(down.pos[1]).toBeGreaterThan(standing(w).pos[1] + 50)
  expect(up.pos).toEqual(down.pos)
  expect(up.fuel).toEqual(down.fuel)
  fly(down, 30, w)
  expect(down.fuel.solid).toEqual([0])
  const climb = down.vel[1]
  fly(down, 1, w)
  expect(down.vel[1]).toBeCloseTo(climb - 9.81, 4)
})

test('its weight, its middle and its push are its parts\' together, and an engine off to one side turns it', () => {
  const d = derive({ parts }, R().steer), each = parts.map(p => { const k = partOf(p.part); return { ...k, mass: k.mass + (k.liquid ?? 0), y: p.at[1] } }), sum = (f: (p: (typeof each)[0]) => number) => each.reduce((s, p) => s + f(p), 0)
  expect(d.mass).toBe(sum(p => p.mass))
  expect(d.middle[1]).toBeCloseTo(sum(p => p.mass * (p.y + (p.span[0] + p.span[1]) / 2)) / d.mass, 6)
  expect(d.thrust).toBe(sum(p => p.engine?.thrust ?? 0))
  const lopsided = R([...parts, { part: 'small_engine', at: [1, 0, 0] }]), p = standing(lopsided)
  launch(p)
  p.throttling = 1
  fly(p, 3, lopsided)
  expect(nose(p)[0]).toBeLessThan(-0.05)
})
