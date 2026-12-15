// What shapes3d keeps for each plugin that asks what is in the way (`kept`): the answers read from it are
// the answers of a scan over every shape, after a shape moves and after a row comes, and a plugin's
// `drop` leaves shapes out of that plugin's answers only. The world is a page-like `w` over rows of its
// own: 600 shapes of six kinds, among them a bolt 0.1 m wide, and planes.
import { expect, test, vi } from 'vitest'
import type { W } from '#engine/engine.ts'
import { along, move, near, shapes, words } from './shapes3d.sim.ts'
import { fixed } from './shapes3d.walker.ts'

const kinds = {
  crate: { shape: { box: { size: [2, 2, 2] } } }, bolt: { shape: { box: { size: [0.1, 0.1, 0.1] } } },
  post: { shape: { cylinder: { radius: 0.5, height: 3 } } }, deck: { shape: { plane: { size: [4, 4] } } },
  pole: { shape: { cylinder: { radius: 0.2, height: 2 } } }, wall: { shape: { box: { size: [6, 3, 0.3] } } },
}
const make = (shapes3d: Record<string, unknown> = {}) => {
  let seed = 7
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const names = Object.keys(kinds)
  const rows = Array.from({ length: 600 }, (_, i) => ({ id: i + 1, kind: names[i % names.length], data: { pos: [r() * 100 - 50, 0, r() * 100 - 50], yaw: r() * 6, was: null } as Record<string, unknown> }))
  const world = { shapes3d: { kinds, ...shapes3d } }
  const w = { world, all: (k: string) => rows.filter(x => x.kind === k), get: (id: number) => rows.find(x => x.id === id) } as unknown as W
  return { w, rows, r }
}
const scanNear = (w: W, x: number, z: number, r: number) => shapes(w).filter(p => words[p.word].base && words[p.word].gap(p.shape[p.word], x, z) <= r)
const scanAlong = (w: W, from: number[], dir: number[], far: number) => shapes(w).filter(p => {
  const { x, z, reach } = words[p.word].middle(p.shape[p.word])
  const ex = dir[0] * far, ez = dir[2] * far, len2 = ex * ex + ez * ez
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - from[0]) * ex + (z - from[2]) * ez) / len2)) : 0
  return Math.hypot(x - (from[0] + ex * t), z - (from[2] + ez * t)) <= reach
})
const ids = (ps: { id: number }[]) => ps.map(p => p.id)

test('near and along answer as a scan over every shape does, in its order, before and after a shape moves and a row comes', () => {
  const { w, rows, r } = make()
  for (let i = 0; i < 200; i++) {
    const x = r() * 120 - 60, z = r() * 120 - 60, a = r() * 6, dir = [Math.sin(a), 0, Math.cos(a)], far = r() * 40, reach = r() * 3
    expect(ids(near(w, x, z, reach))).toEqual(ids(scanNear(w, x, z, reach)))
    expect(ids(along(w, [x, 1, z], dir, far))).toEqual(ids(scanAlong(w, [x, 1, z], dir, far)))
  }
  move(w, rows[0], [3, 0, 3], 0)
  expect(ids(near(w, 3, 3, 0.5))).toContain(rows[0].id)
  expect(ids(near(w, 3, 3, 0.5))).toEqual(ids(scanNear(w, 3, 3, 0.5)))
  rows.push({ id: 9999, kind: 'post', data: { pos: [80, 0, 80], yaw: 0, was: null } })
  expect(ids(near(w, 80, 80, 0.1))).toEqual([9999])
})

test('on a step where nothing moved, no shape is placed or measured again', () => {
  const { w } = make()
  near(w, 0, 0, 2)
  const middle = vi.spyOn(words.box, 'middle'), place = vi.spyOn(words.box, 'place')
  for (let i = 0; i < 50; i++) near(w, i - 25, 0, 2)
  expect(middle).not.toHaveBeenCalled()
  expect(place).not.toHaveBeenCalled()
  middle.mockRestore()
  place.mockRestore()
})

test('a drop leaves shapes under its size, and of its kinds, out of that plugin\'s answers only', () => {
  const { w } = make({ drop: { walker: { under: 0.5, kinds: ['wall'] } } })
  const bolts = (xs: Record<string, any>[]) => xs.filter(x => x.box && (x.box.size[0] === 0.1 || x.box.size[0] === 6)).length
  let walking = 0, cover = 0
  for (let x = -50; x < 50; x += 5) for (let z = -50; z < 50; z += 5) {
    walking += bolts(fixed(w, x, z, 5))
    cover += bolts(near(w, x, z, 5).map(p => p.shape))
  }
  expect(walking).toBe(0)
  expect(cover).toBeGreaterThan(0)
})

test('a drop naming no plugin that asks, or no kind, throws', () => {
  expect(() => near(make({ drop: { nobody: {} } }).w, 0, 0, 1)).toThrow(/nobody/)
  expect(() => near(make({ drop: { cover3d: { kinds: ['ghost'] } } }).w, 0, 0, 1)).toThrow(/ghost/)
})
