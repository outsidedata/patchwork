// walker's bodies for imprint3d: a round foot where each stands on the ground.
import { expect, test } from 'vitest'
import type { Plugins } from '#engine/browser.ts'
import { contacts } from './walker.imprint3d.ts'

const page = (rows: unknown[], world: object = { walker: { kinds: { ball: { radius: 0.3 } } } }) => ({ wire: { rows, scene: { world } } }) as unknown as Plugins

test('a walking body presses a round foot at its pos, and one in the air, limp or of another kind presses nothing', () => {
  const at = { pos: [1, 2, 3], grounded: true }
  const got = contacts(page([
    { id: 1, kind: 'ball', data: at }, { id: 2, kind: 'ball', data: { ...at, grounded: false } },
    { id: 3, kind: 'ball', data: { ...at, limp: true } }, { id: 4, kind: 'crate', data: at },
  ]))
  expect(got.map(c => c.key)).toEqual(['walker 1'])
  expect(got[0].from).toEqual([0.7, 2, 3])
  expect(got[0].to).toEqual([1.3, 2, 3])
  expect(() => contacts(page([], {}))).toThrow('world.walker gives no kinds')
})
