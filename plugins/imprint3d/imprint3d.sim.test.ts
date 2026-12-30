// imprint3d's list of prints and the check of its numbers: what a foot, a wheel and a lying thing leave in soft ground.
import { expect, test } from 'vitest'
import { check, pressedAt, prints, type Contact, type Numbers, type Shape } from './imprint3d.sim.ts'

const DT = 1 / 60
const numbers = (): Numbers => ({
  maps: [{ reach: 12, cell: 0.0125, fade: 2 }, { reach: 48, cell: 0.05, fade: 8 }],
  moves: 24, most: 1000, still: 0.6, mods: { land: 'terrain3d', contacts: ['anim'] },
})
const flat = (length: number, width: number): Shape => ({ length, width, under: () => 0 })
// snow 0.2 m deep whose top is at 0, filling in over 100 s
const snow = (depth = 0.2, recover = 100) => ({ height: () => 0, soft: () => ({ depth, recover, edge: 0.03 }) })

const SOLE = flat(0.3, 0.1)
// A walk of `steps` steps of 0.7 m: each foot in turn planted for 0.5 s, its heel at the step's place, and swung 1.4 m on.
function walk(list: ReturnType<typeof prints>, land: ReturnType<typeof snow>, steps: number) {
  let n = 0
  for (let s = 0; s < steps; s++) for (let i = 0; i < 30; i++, n++) {
    const foot = (k: number, x: number, y: number): Contact => ({ key: `foot ${k}`, shape: SOLE, from: [x, y, k * 0.2], to: [x + 0.3, y, k * 0.2], plants: true })
    const t = i / 30
    list.press([foot(s % 2, s * 0.7, -0.2), foot(1 - (s % 2), (s - 1 + 2 * t) * 0.7, -0.2 + 0.15 * Math.sin(Math.PI * t))], land, n * DT)
  }
  return n * DT
}

test('right numbers pass, and the first wrong or missing one is named', () => {
  expect(() => check(numbers())).not.toThrow()
  expect(() => check({ ...numbers(), most: 0 })).toThrow('world.imprint3d.most 0 is not a whole number of prints above 0')
  expect(() => check({ ...numbers(), maps: [numbers().maps[1], numbers().maps[0]] })).toThrow('is not wider and coarser than the map before it')
  expect(() => check({ ...numbers(), mods: { contacts: ['anim'] } })).toThrow('the scene names no world.imprint3d.mods.land')
  expect(() => check({ ...numbers(), mods: { land: 'terrain3d' } })).toThrow('the scene names no plugin in world.imprint3d.mods.contacts')
})

test('ten steps leave ten footprints with untouched snow between them', () => {
  const list = prints(1000, 0.6), land = snow()
  const time = walk(list, land, 10), all = list.all()
  expect(all.map(p => Number((p.a[0] / 0.7).toFixed(3)))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
  all.forEach((p, s) => {
    expect(pressedAt(all, s * 0.7 + 0.15, (s % 2) * 0.2, time)).toBeGreaterThan(0.18)
    expect(pressedAt(all, s * 0.7 + 0.5, (s % 2) * 0.2, time)).toBe(0)
  })
})

test('a wheel leaves one unbroken rut from where it began to where it is, its tread in it and no deeper than the snow', () => {
  const tread: Shape = { length: 0.1, width: 0.3, under: u => (u < 0.5 ? 0 : 0.03) }
  const list = prints(1000, 0.6), land = snow()
  let x = 0, n = 0
  const at = (y: number): Contact => ({ key: 'w', shape: tread, from: [x, y, 0], to: [x, y, 0], along: [1, 0], rolls: true })
  for (; n < 120; n++, x += 0.08) list.press([at(-0.5)], land, n * DT)
  x -= 0.08
  const time = n * DT, all = list.all(), got: number[] = []
  for (let s = 0; s <= x; s += 0.01) got.push(pressedAt(all, s, 0, time))
  expect(Math.min(...got)).toBeGreaterThan(0.16)
  expect(Math.max(...got)).toBeLessThanOrEqual(0.2)
  expect(got.filter(d => d < 0.175).length / got.length).toBeCloseTo(0.5, 1)
  expect(pressedAt(all, 1, 0.16, time)).toBe(0)
  expect(all.length).toBeLessThan(15)
})

test('a wheel creeping sideways a millimetre at a time leaves a few prints, not one a step, and is always in one', () => {
  const list = prints(1000, 0.6), land = snow()
  for (let n = 0; n < 300; n++) {
    const at = [1, -0.2, n * 0.001]
    list.press([{ key: 'w', shape: flat(0.1, 0.3), from: at, to: at, along: [1, 0], rolls: true }], land, n * DT)
    expect(pressedAt(list.all(), 1, at[2], n * DT)).toBeGreaterThan(0.15)
  }
  expect(list.all().length).toBeLessThan(10)
})

test('a print fills in over time, but not under what still stands in it', () => {
  const list = prints(1000, 0.6), land = snow()
  const foot: Contact = { key: 'f', shape: SOLE, from: [0, -0.2, 0], to: [0.3, -0.2, 0], plants: true }
  for (let n = 0; n < 60 * 200; n++) list.press([foot], land, n * DT)
  expect(pressedAt(list.all(), 0.15, 0, 200)).toBeGreaterThan(0.19)
  expect(list.all()).toHaveLength(1)
  list.press([], land, 200)
  expect(pressedAt(list.all(), 0.15, 0, 300)).toBeCloseTo(0.2 * Math.exp(-1), 2)
})

test('the deeper of two prints shows, one is never deeper than its ground, and firm ground takes none', () => {
  const list = prints(1000, 0.6)
  const lies = (key: string, y: number): Contact => ({ key, shape: flat(1, 1), from: [0, y, 0], to: [1, y, 0] })
  list.press([lies('a', -0.15), lies('b', -0.05)], snow(), 0)
  expect(pressedAt(list.all(), 0.5, 0, 0)).toBeCloseTo(0.15)
  list.press([lies('c', -3)], snow(), 0)
  expect(pressedAt(list.all(), 0.5, 0, 0)).toBeCloseTo(0.2)
  const firm = prints(1000, 0.6)
  firm.press([lies('a', -1)], snow(0), 0)
  expect(firm.all()).toHaveLength(0)
})

test('past the most kept, the oldest go first', () => {
  const list = prints(5, 0.6)
  walk(list, snow(), 400)
  expect(list.all().map(p => Math.round(p.a[0] / 0.7))).toEqual([395, 396, 397, 398, 399])
})
