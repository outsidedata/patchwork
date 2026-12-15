// walker's cylinder for imprint3d: its underside over a ground point.
import { expect, test } from 'vitest'
import { behaviors } from './walker.imprint3d.ts'

const { cylinder } = behaviors()

test('a walking body\'s underside is its foot within its radius, or half a cell where that is more', () => {
  const body = { pos: [1, 2, 3], radius: 0.3, height: 1.8 }
  expect(cylinder.under(body, 1.2, 3, { cell: 0.0625 })).toBe(2)
  expect(cylinder.under(body, 1.4, 3, { cell: 0.0625 })).toBeUndefined()
  expect(cylinder.under(body, 1.4, 3, { cell: 1 })).toBe(2)
  expect(cylinder.span(body)).toEqual({ at: [1, 2, 3], reach: 0.3 })
})
