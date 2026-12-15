// anim's capsule for imprint3d: its underside over a ground point.
import { expect, test } from 'vitest'
import { behaviors } from './anim.imprint3d.ts'

const { capsule } = behaviors()

test('a lying capsule\'s underside is its line less its radius under it, and nothing beside it', () => {
  const c = { key: 'k', a: [0, 1, 0], b: [1, 1, 0], radius: 0.1 }
  expect(capsule.under(c, 0.5, 0, { cell: 0 })).toBeCloseTo(0.9)
  expect(capsule.under(c, 0.5, 0.06, { cell: 0 })).toBeCloseTo(1 - Math.sqrt(0.01 - 0.0036))
  expect(capsule.under(c, 0.5, 0.2, { cell: 0 })).toBeUndefined()
})

test('a point half a cell nearer is under the capsule\'s line', () => {
  const c = { key: 'k', a: [0, 1, 0], b: [1, 1, 0], radius: 0.1 }
  expect(capsule.under(c, 0.5, 0.15, { cell: 0.3 })).toBeCloseTo(0.9)
})

test('a sloping capsule\'s underside is its lowest point over the ground point', () => {
  const c = { key: 'k', a: [0, 1, 0], b: [0, 0.2, 0.05], radius: 0.05 }
  expect(capsule.under(c, 0, 0.05, { cell: 0 })).toBeCloseTo(0.15, 3)
  const ball = { key: 'k', a: [2, 0.5, 2], b: [2, 0.5, 2], radius: 0.1 }
  expect(capsule.under(ball, 2, 2, { cell: 0 })).toBeCloseTo(0.4)
})
