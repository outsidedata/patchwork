// The rule engine on its own: a module grown on keeps its id and age while the modules a rule makes are new; the
// functions that look along an axis; a cut takes away what follows on its axis, leaves its stump and stays made as
// the plant grows on; a pinch stops a shoot; and a plant grown twice is the same plant.
import { expect, test } from 'vitest'
import { grow, jobsOf } from './plants3d.rules.ts'
import { seasons, words, type Plant } from './plants3d.words.ts'

const shoot: Plant = {
  pictures: {},
  seed: 'A(n:0)',
  step: 1,
  year: 40,
  states: seasons(40, [['grow', 0], ['rest', 30]]),
  weaknesses: {},
  reckon: words().reckon,
  rules: [
    { of: 'A', if: "state('grow')", to: 'I(l:1) B A(n:n + 1)' },
    { of: 'B', if: "day == 0 && year > 0 && count('B') < 2", to: '[ A(n:0) ]' },
  ],
  draw: { I: { stem: { length: 'l', radius: 0.01, colour: "'#000000'" } } },
  stump: 'X',
  tips: { A: '' },
  jobs: { cut: { job: words().jobs.cut, n: {} }, pinch: { job: words().jobs.pinch, n: {} } },
}
const symbols = (s: { s: string }[]) => s.map(m => m.s).join('')

test('a module grown on keeps its id and its age; the ones a rule makes are new', () => {
  const s = grow(shoot, 3, [], [])
  expect(symbols(s)).toBe('IBIBIBA')
  const apex = s[s.length - 1]
  expect(apex.id).toBe(0)
  expect(apex.p.age).toBe(3)
  expect(apex.p.n).toBe(3)
  expect(s[0].p.age).toBe(2)
})

test('count looks along its own axis: only the last two buds of last year break', () => {
  // on the first day of its second year: the two buds furthest along break; the bud the apex lays that same day was
  // not there when the step began
  expect(symbols(grow(shoot, 40, [], []))).toBe('IB'.repeat(27) + 'I[A]I[A]IBA')
})

test('a cut takes away what is past the next stem piece, leaves its stump, and the plant grows on from what was left', () => {
  const before = grow(shoot, 10, [], [])
  const second = before.filter(m => m.s === 'I')[1]
  const cut = { job: 'cut', id: second.id, age: 10 }
  const after = grow(shoot, 10, [cut], [])
  expect(symbols(after)).toBe('IBIBX')
  // the apex was taken, so nothing grows on that axis; next year the two buds under the cut break
  expect(symbols(grow(shoot, 39, [cut], []))).toBe('IBIBX')
  expect(symbols(grow(shoot, 40, [cut], []))).toBe('I[A]I[A]X')
  expect(grow(shoot, 55, [cut], [])).toEqual(grow(shoot, 55, [cut], []))
})

test('a pinch given at a stem piece stops the shoot at the tip past it', () => {
  const at = grow(shoot, 5, [], []).filter(m => m.s === 'I')[1]
  const pinched = grow(shoot, 9, [{ job: 'pinch', id: at.id, age: 5 }], [])
  expect(symbols(pinched)).toBe('IBIBIBIBIB')
})

test('a job is given only at the parts it takes: a cut at a stem piece with one past it, never at a bud or the tip', () => {
  const s = grow(shoot, 3, [], [])
  const takes = jobsOf(s, shoot)
  const [i0, i1, i2] = s.filter(m => m.s === 'I')
  expect(takes[i0.id]).toEqual(['cut', 'pinch'])
  expect(takes[i1.id]).toEqual(['cut', 'pinch'])
  expect(takes[i2.id]).toEqual(['pinch'])
  for (const m of s.filter(m => m.s !== 'I')) expect(takes[m.id]).toBeUndefined()
})

test('a job the plant cannot take throws, saying why', () => {
  const s = grow(shoot, 3, [], [])
  const apex = s[s.length - 1]
  expect(() => grow(shoot, 3, [{ job: 'cut', id: apex.id, age: 3 }], [])).toThrow('a cut is given at a stem, and module 0 is A')
  expect(() => grow(shoot, 3, [{ job: 'cut', id: 999, age: 3 }], [])).toThrow('there is no module 999')
  expect(() => grow(shoot, 3, [{ job: 'graft', id: apex.id, age: 3 }], [])).toThrow('there is no job graft')
})
