import { expect, test } from 'vitest'
import { areas, reached, type Area } from './world3d.areas.ts'

// a country, three cities 3 km apart, a tavern in each city
const country = (): Area[] => areas({ areas: [
  { name: 'country', parent: -1, children: [1, 3, 5], last: 6, min: [0, 0, 0], max: [6100, 20, 100] },
  { name: 'city a', parent: 0, children: [2], last: 2, min: [0, 0, 0], max: [100, 20, 100] },
  { name: 'city a/tavern', parent: 1, children: [], last: 2, min: [40, 0, 40], max: [60, 10, 60] },
  { name: 'city b', parent: 0, children: [4], last: 4, min: [3000, 0, 0], max: [3100, 20, 100] },
  { name: 'city b/tavern', parent: 3, children: [], last: 4, min: [3040, 0, 40], max: [3060, 10, 60] },
  { name: 'city c', parent: 0, children: [6], last: 6, min: [6000, 0, 0], max: [6100, 20, 100] },
  { name: 'city c/tavern', parent: 5, children: [], last: 6, min: [6040, 0, 40], max: [6060, 10, 60] },
] })

test('standing in city a, b and c are dropped whole, and nothing under them is looked at', () => {
  const r = reached(country(), [50, 2, 50], 1000)
  expect([...r.kept]).toEqual([1, 1, 1, 0, 0, 0, 0])
  expect(r.dropped).toEqual([3, 5])
  // the country, a, a's tavern, b, c: never b's tavern or c's
  expect(r.tested).toBe(5)
})

test('reach is measured to the nearest point of the box, 0 inside it', () => {
  const all = country()
  // 950 m east of a's edge: a in reach at 1000, out at 900
  expect(reached(all, [1050, 2, 50], 1000).kept[1]).toBe(1)
  expect(reached(all, [1050, 2, 50], 900).kept[1]).toBe(0)
  // inside the tavern's box at reach 0
  expect([...reached(all, [50, 2, 50], 0).kept]).toEqual([1, 1, 1, 0, 0, 0, 0])
})

test('an area in reach still has its own areas looked at', () => {
  // in a, 30 m from its tavern's box, reach 20: a kept, its tavern dropped
  const r = reached(country(), [5, 2, 50], 20)
  expect([...r.kept.slice(0, 3)]).toEqual([1, 1, 0])
})

test('an area holding nothing (no box) passes its children through', () => {
  const all = areas({ areas: [
    { name: 'top', parent: -1, children: [1], last: 2 },
    { name: 'empty', parent: 0, children: [2], last: 2 },
    { name: 'house', parent: 1, children: [], last: 2, min: [0, 0, 0], max: [10, 10, 10] },
  ] })
  expect([...reached(all, [5, 5, 5], 1).kept]).toEqual([1, 1, 1])
  expect([...reached(all, [500, 5, 5], 1).kept]).toEqual([1, 1, 0])
})
