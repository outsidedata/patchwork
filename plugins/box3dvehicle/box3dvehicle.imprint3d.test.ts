// box3dvehicle's hyperbox for imprint3d: its underside over a ground point.
import { expect, test } from 'vitest'
import { behaviors } from './box3dvehicle.imprint3d.ts'

const { hyperbox } = behaviors()

test('an upright box\'s underside is its bottom face, half a cell wider, and nothing beyond', () => {
  const box = { at: [0, 1, 0], rot: [0, 0, 0, 1], half: [1, 0.5, 2] }
  expect(hyperbox.under(box, 0.5, 1, { cell: 0 })).toBeCloseTo(0.5)
  expect(hyperbox.under(box, 1.05, 0, { cell: 0 })).toBeUndefined()
  expect(hyperbox.under(box, 1.05, 0, { cell: 0.125 })).toBeCloseTo(0.5)
})

test('a box turned about its long side has its lowest edge under the point', () => {
  const s = Math.sin(Math.PI / 8), c = Math.cos(Math.PI / 8)
  const box = { at: [0, 1, 0], rot: [0, 0, s, c], half: [0.5, 0.5, 1] }
  expect(hyperbox.under(box, 0, 0, { cell: 0 })).toBeCloseTo(1 - Math.SQRT2 * 0.5)
})
