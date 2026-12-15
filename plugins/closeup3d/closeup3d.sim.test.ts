// A view stands in the thing's own frame. A use from walking up to leaving is proven on a booted game, the tavern of
// games/demo_closeup3d (`demo_closeup3d.sim.test.ts`).
import { expect, test } from 'vitest'
import { viewOf } from './closeup3d.sim.ts'

test('a view is in the thing\'s frame: ahead is the way it faces, right is to its right', () => {
  // facing +x (yaw π/2), a camera 2 m ahead and 1 m right stands at +2 x and −1 z
  const v = viewOf([10, 0, 5], Math.PI / 2, { pos: [1, 1.5, 2], look: [0, 1, 0], fov: 40 })
  expect(v.eye.map(n => +n.toFixed(6))).toEqual([12, 1.5, 4])
  expect(v.look.map(n => +n.toFixed(6))).toEqual([10, 1, 5])
})
