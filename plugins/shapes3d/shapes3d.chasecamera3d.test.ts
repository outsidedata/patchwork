// shapes3d's mod for chasecamera3d, named by the scene's `world.chasecamera3d.mods.reach`. The test hands
// the mod a page of its own, as shapes3d.particle3d.test.ts does: a crate (a box 2 m on a side), a post (a
// cylinder), a deck (a plane) and a pane (a hyperplane), each a row of its kind, and asks how far a ball
// of 0.3 m goes along lines that meet each, miss each, start nearer than the ball to each and start inside.
import { expect, test } from 'vitest'
import type { Plugins } from '#engine/browser.ts'
import { reach } from './shapes3d.chasecamera3d.ts'

const k = { radius: 0.3, step: 1 }
const world = {
  shapes3d: {
    kinds: {
      crate: { shape: { box: { size: [2, 2, 2] } } },
      post: { shape: { cylinder: { radius: 0.5, height: 3 } } },
      deck: { shape: { plane: { size: [4, 4] } } },
      pane: { shape: { hyperplane: { size: [4, 4] } } },
      mesh: { shape: { triangles: { triangles: [[[0, 0, 0], [1, 0, 0], [0, 0, 1]]] } } },
    },
  },
}
const page = (...rows: { kind: string; pos: number[]; yaw?: number; rot?: number[] }[]) =>
  ({ wire: { scene: { world }, rows: rows.map((r, id) => ({ id: id + 1, kind: r.kind, data: { pos: r.pos, yaw: r.yaw ?? 0, rot: r.rot } })) } }) as unknown as Plugins
const along = (plugins: Plugins, from: number[], dir: number[], far = 20) => reach(plugins, from, dir, far, k)

test('a ball stops a radius short of a crate\'s side, a post\'s side, a deck\'s face and a pane\'s face, and goes the whole way where nothing is', () => {
  const crate = page({ kind: 'crate', pos: [0, 0, 0] })
  expect(along(crate, [-6, 1, 0], [1, 0, 0])).toBeCloseTo(6 - 1 - 0.3, 9)
  expect(along(crate, [0, 8, 0], [0, -1, 0])).toBeCloseTo(8 - 2 - 0.3, 9)
  // Wide of the crate by more than the ball, and off the end of it: nothing is met.
  expect(along(crate, [-6, 1, 1.4], [1, 0, 0])).toBe(20)
  expect(along(crate, [-6, 1, 0], [-1, 0, 0])).toBe(20)

  const post = page({ kind: 'post', pos: [8, 0, 0] })
  expect(along(post, [3, 1, 0], [1, 0, 0])).toBeCloseTo(8 - 0.5 - 0.3 - 3, 9)
  expect(along(post, [8, 6, 0], [0, -1, 0])).toBeCloseTo(6 - 3 - 0.3, 9)

  for (const kind of ['deck', 'pane']) {
    const flat = page({ kind, pos: [0, 0.5, 0], rot: [0, 0, 0, 1] })
    expect(along(flat, [0, 5, 0], [0, -1, 0])).toBeCloseTo(5 - 0.5 - 0.3, 9)
    expect(along(flat, [0, -3, 0], [0, 1, 0])).toBeCloseTo(3 + 0.5 - 0.3, 9)
    // Past its edge by more than the ball.
    expect(along(flat, [3, 5, 0], [0, -1, 0])).toBe(20)
  }
})

test('a line that meets a shape beyond `far` meets nothing, the nearest of several is the one it stops at, and a ball already touching one is stopped at once', () => {
  const two = page({ kind: 'crate', pos: [10, 0, 0] }, { kind: 'crate', pos: [0, 0, 0] })
  expect(along(two, [-6, 1, 0], [1, 0, 0], 4)).toBe(4)
  expect(along(two, [-6, 1, 0], [1, 0, 0])).toBeCloseTo(4.7, 9)
  // Inside the crate grown by the ball, and the line's either way out of it is a shape's.
  expect(along(two, [1.2, 1, 0], [1, 0, 0])).toBe(0)
  expect(along(two, [0, 1, 0], [1, 0, 0])).toBe(0)

  const deck = page({ kind: 'deck', pos: [0, 0.5, 0] })
  // 0.1 m over it: going down touches it now, going up is let go.
  expect(along(deck, [0, 0.6, 0], [0, -1, 0])).toBe(0)
  expect(along(deck, [0, 0.6, 0], [0, 1, 0])).toBe(20)
})

test('a shape of a word it has no behavior for throws naming its kind and word', () => {
  expect(() => along(page({ kind: 'mesh', pos: [0, 0, 0] }), [-5, 0, 0], [1, 0, 0])).toThrow('chasecamera3d\'s reach has no behavior for mesh, a shape of the word triangles')
})
