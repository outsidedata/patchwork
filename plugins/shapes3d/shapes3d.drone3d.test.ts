// shapes3d's mod for drone3d: a ball flown at a post, a wall and a hyperplane from every side, faster than
// each is thick in a step, touches each a radius off its surface and is turned back the way it came.
import { expect, test } from 'vitest'
import type { W } from '#engine/engine.ts'
import { meets } from './shapes3d.drone3d.ts'

const R = 0.15
const rows = [
  { id: 1, kind: 'post', data: { pos: [0, 0, 0], yaw: 0 } },
  { id: 2, kind: 'flag', data: { pos: [20, 0, 0], yaw: 0 } },
  { id: 3, kind: 'sheet', data: { pos: [40, 5, 0], rot: [0, 0, 0, 1] } },
]
const w = {
  world: { shapes3d: { kinds: {
    post: { shape: { box: { size: [0.3, 4, 0.3] } } },
    flag: { shape: { cylinder: { radius: 0.05, height: 4 } } },
    sheet: { shape: { hyperplane: { size: [4, 4] } } },
  } } },
  all: (kind: string) => rows.filter(r => r.kind === kind),
  get: (id: number) => rows.find(r => r.id === id),
  find: (kind: string) => rows.find(r => r.kind === kind),
} as unknown as W

test('a ball is stopped at a radius off a box, a cylinder and a hyperplane', () => {
  const box = meets(w, [-5, 2, 0], [1, 0, 0], 10, R)!
  expect(box.t).toBeCloseTo(5 - 0.15 - R, 9)
  expect(box.normal[0]).toBeCloseTo(-1, 9)
  const pole = meets(w, [20, 2, 5], [0, 0, -1], 10, R)!
  expect(pole.t).toBeCloseTo(5 - 0.05 - R, 9)
  expect(pole.normal[2]).toBeCloseTo(1, 9)
  const under = meets(w, [40, 1, 0], [0, 1, 0], 10, R)!
  expect(under.t).toBeCloseTo(4 - R, 9)
  expect(under.normal[1]).toBeCloseTo(-1, 9)
})

test('a ball that passes clear, or falls short, touches nothing, and one inside is sent back out', () => {
  expect(meets(w, [-5, 2, 0.4], [1, 0, 0], 10, R)).toBeUndefined()
  expect(meets(w, [-5, 2, 0], [1, 0, 0], 4, R)).toBeUndefined()
  const inside = meets(w, [-0.1, 2, 0], [1, 0, 0], 1, R)!
  expect(inside.t).toBe(0)
  expect(inside.normal[0]).toBeCloseTo(-1, 9)
})
