import { expect, test } from 'vitest'
import { growing } from './plants3d.rules.ts'
import { joined, words, type Plant } from './plants3d.words.ts'

// A plant with two weaknesses that grows nothing and draws nothing: only its counts move.
const plant = (over: Partial<Plant> = {}): Plant => ({
  pictures: {},
  seed: 'S',
  step: 1,
  year: 10,
  states: {},
  weaknesses: {
    hungry: { got: 'food', from: 5, below: 1, recover: 2 },
    soggy: { got: 'water', to: 8, above: 3, recover: 1 },
  },
  reckon: words().reckon,
  rules: [],
  draw: {},
  stump: '',
  tips: {},
  jobs: {},
  ...over,
})
test('a count rises by below outside its range, falls by recover back in it, never below 0; not given is inside', () => {
  const p = plant()
  const at = (age: number, given: { name: string; age: number; value: number }[]) => growing(p, age, [], given).counts
  expect(at(4, [{ name: 'food', age: 0, value: 1 }])).toEqual({ hungry: 4, soggy: 0, total: 4 })
  expect(at(6, [{ name: 'food', age: 0, value: 1 }, { name: 'food', age: 4, value: 5 }])).toEqual({ hungry: 0, soggy: 0, total: 0 })
  expect(at(5, [{ name: 'food', age: 0, value: 1 }, { name: 'food', age: 5, value: 9 }])).toEqual({ hungry: 2, soggy: 0, total: 2 })
  expect(at(6, [])).toEqual({ hungry: 0, soggy: 0, total: 0 })
})

test("a words mod's reckon takes plants3d's place", () => {
  const w = joined([{ grows: {}, jobs: {}, reckon: (counts, weaknesses) => ({ ...Object.fromEntries(Object.keys(weaknesses).map(n => [n, counts[n] + 10])), total: counts.total + 1 }) }])
  expect(growing(plant({ reckon: w.reckon }), 2, [], []).counts).toEqual({ hungry: 20, soggy: 20, total: 2 })
})
