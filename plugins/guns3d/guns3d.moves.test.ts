// guns3d's moves: a reload's channels read at moments between its keys, its fade, the drops and throws a playhead
// passes, and the moves `check` refuses, each naming what is wrong.
import { expect, test } from 'vitest'
import { at, check, passed, posed, quat, weight, type Move } from './guns3d.moves.ts'

const reload: Move = {
  length: 2,
  loop: false,
  done: 1.3,
  fade: [0.2, 0.4],
  hands: { left: [[0, { gun: 'support' }, 'linear'], [1, { body: 'pouch' }, 'both']] },
  grips: { left: [[0, 'grip', 'linear'], [0.5, 'open', 'linear']] },
  gun: [[0, [0, 0, 0], [0, 0, 0], 'linear'], [1, [0, -0.1, 0], [0, 0, -30], 'linear']],
  body: [[0, { Head: [0, 0, 0] }, 'linear'], [1, { Head: [20, 0, 0] }, 'step']],
  clips: [[0.2, 'reload']],
  parts: [[0.3, 'grab', 'magazine', 'left'], [0.6, 'drop', 'magazine', 'mag', [0, 0, -1]], [1, 'take', 'magazine', 'left'], [1.4, 'seat', 'magazine']],
  throws: [[0.6, 'dust', 'port', [1, 0, 0]]],
}

test('a move read between its keys: the place pair and its eased share, the gun and grips between, a step ease held, the clip since it began, each part where its last key put it', () => {
  check(reload, 'reload')
  const p = posed(reload, 0.5)
  expect(p.hands.left).toEqual({ from: { gun: 'support' }, to: { body: 'pouch' }, s: 0.5 })
  expect(p.hands.right).toBeUndefined()
  expect(p.grips.left).toEqual({ from: 'open', to: 'open', s: 0 })
  expect(posed(reload, 0.25).grips.left).toEqual({ from: 'grip', to: 'open', s: 0.5 })
  expect(p.gun!.at[1]).toBeCloseTo(-0.05, 9)
  const half = quat([0, 0, -15])
  p.gun!.turn.forEach((v, i) => expect(v).toBeCloseTo(half[i], 9))
  // the step ease holds the first value until its key, then the second
  expect(p.body!.Head).toEqual(quat([0, 0, 0]))
  const twenty = quat([20, 0, 0])
  posed(reload, 1).body!.Head.forEach((v, i) => expect(v).toBeCloseTo(twenty[i], 12))
  expect(p.clip).toEqual({ clip: 'reload', t: 0.3 })
  expect(posed(reload, 0.1).clip).toBeUndefined()
  expect(posed(reload, 0.2).parts).toEqual({})
  expect(posed(reload, 0.4).parts).toEqual({ magazine: { held: 'left' } })
  expect(posed(reload, 0.7).parts).toEqual({ magazine: 'gone' })
  expect(posed(reload, 1.2).parts).toEqual({ magazine: { held: 'left' } })
  expect(posed(reload, 1.5).parts).toEqual({ magazine: 'seated' })
  // past the last key, the last value
  expect(posed(reload, 1.9).hands.left).toEqual({ from: { body: 'pouch' }, to: { body: 'pouch' }, s: 0 })
})

test('an act fades in over its first and out over its last, held at its length; a carry plays round and round at full once faded in', () => {
  expect(weight(reload, 0)).toBe(0)
  expect(weight(reload, 0.1)).toBeCloseTo(0.5, 9)
  expect(weight(reload, 1)).toBe(1)
  expect(weight(reload, 1.8)).toBeCloseTo(0.5, 9)
  expect(weight(reload, 2)).toBe(0)
  expect(at(reload, 2.5)).toBe(2)
  const carry: Move = { length: 3, loop: true, done: 0, fade: [0.3, 0], hands: { left: [[0, { gun: 'grip' }, 'linear']] } }
  check(carry, 'ready')
  expect(at(carry, 7)).toBeCloseTo(1, 9)
  expect(weight(carry, 0.15)).toBeCloseTo(0.5, 9)
  expect(weight(carry, 30)).toBe(1)
})

test('the drops and throws a playhead passes, each once, in time order, its moment in (from, to]', () => {
  expect(passed(reload, 0, 0.59)).toEqual([])
  expect(passed(reload, 0.59, 0.6)).toEqual([
    { t: 0.6, effect: 'mag', point: 'magazine', way: [0, 0, -1], drops: true },
    { t: 0.6, effect: 'dust', point: 'port', way: [1, 0, 0], drops: false },
  ])
  expect(passed(reload, 0.6, 2)).toEqual([])
})

test('check refuses a move out of shape, naming the move, the channel and the key', () => {
  const bad = (patch: Record<string, unknown>) => () => check({ ...reload, ...patch }, 'reload')
  expect(bad({ length: 0 })).toThrow('the move reload has a length of 0, and it is seconds above 0')
  expect(bad({ done: 3 })).toThrow('the move reload is done at 3, and it is seconds from 0 to its length, 2')
  expect(bad({ wobble: [] })).toThrow('the move reload has wobble')
  expect(bad({ gun: [[1, [0, 0, 0], [0, 0, 0], 'linear'], [0.5, [0, 0, 0], [0, 0, 0], 'linear']] })).toThrow("the move reload's gun key 1 is at 0.5, before the key before it at 1")
  expect(bad({ hands: { left: [[0, { hip: 'x' }, 'linear']] } })).toThrow("the move reload's hands.left key 0 is")
  expect(bad({ grips: { left: [[0, 'grip', 'sudden']] } })).toThrow("the move reload's grips.left key 0 eases \"sudden\", and an ease is linear, in, out, both, step")
  expect(bad({ body: [[0, { Head: [0, 0, 0] }, 'linear'], [1, { Neck: [0, 0, 0] }, 'linear']] })).toThrow('every key of the body names the same bones')
  expect(bad({ parts: [[0.3, 'take', 'magazine', 'left']] })).toThrow('takes magazine, which is not let go then: drop it first')
  expect(bad({ parts: [[0.3, 'grab', 'magazine', 'left']] })).toThrow('ends with magazine in the left hand: a move ends with every part back in the gun')
  expect(bad({ loop: true })).toThrow('is a carry and throws or drops')
})
