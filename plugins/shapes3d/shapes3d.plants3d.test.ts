// shapes3d's mod for plants3d: a point meets each word at the nearest point of its surface, below 0 inside it; a stem
// grown into a box goes no further in than its radius and heads along it; a stem that clings to a post climbs it.
import { expect, test } from 'vitest'
import { nearest, type Solid } from '#plugins/plants3d/plants3d.sim.ts'
import { compileDraw, draw, type Ask } from '#plugins/plants3d/plants3d.turtle.ts'
import { behaviors } from './shapes3d.plants3d.ts'

const b = behaviors()

test('each word: the nearest point of its surface, its way out, and how far, below 0 inside', () => {
  const box = { pos: [0, 0, 0], size: [2, 2, 2], yaw: 0 }
  expect(b.box.near(box, [0, 3, 0])).toMatchObject({ at: [0, 2, 0], normal: [0, 1, 0], gap: 1 })
  expect(b.box.near(box, [0.9, 1, 0]).gap).toBeCloseTo(-0.1)
  const post = { pos: [0, 0, 0], radius: 0.5, height: 2 }
  expect(b.cylinder.near(post, [1.5, 1, 0]).gap).toBeCloseTo(1)
  expect(b.cylinder.near(post, [0, 1.9, 0])).toMatchObject({ normal: [0, 1, 0] })
  const slab = { pos: [0, 1, 0], size: [2, 2], yaw: 0, slope: 0, thick: 0.2 }
  expect(b.plane.near(slab, [0, 1.5, 0]).gap).toBeCloseTo(0.5)
  expect(b.plane.near(slab, [0, 0.95, 0]).gap).toBeCloseTo(-0.05)
  expect(b.hyperplane.near({ pos: [0, 1, 0], size: [2, 2], rot: [0, 0, 0, 1], thick: 0.2 }, [0, 0.7, 0]).gap).toBeCloseTo(0.1)
})

const ask = (solids: Solid[]): Ask => ({
  ground: () => 0,
  near: nearest(solids, b),
  count: () => 1,
  shape: () => ({ aspect: 1, extent: 1 }),
})
const time = { day: 0, year: 0, season: 'spring', step: 1 }
const stemOf = (fields: Record<string, string | number>, solids: Solid[]) => {
  const str = [{ s: 'I', p: { age: 0 }, id: 0 }]
  return draw(str, compileDraw({ I: { stem: { length: 2, radius: 0.01, colour: "'#000000'", ...fields } } }, {})(time), [0, 0, 0], [0, 0, 0, 1], ask(solids), 40).stems[0]
}

test('a stem grown into a box stays out of it and runs along its underside', () => {
  const roof = { id: 1, word: 'box', shape: { pos: [0, 1, 0], size: [4, 0.5, 4], yaw: 0 } }
  const stem = stemOf({ pitch: 30 }, [roof])
  for (const p of stem.points) expect(nearest([roof], b)(p)!.gap).toBeGreaterThan(0.009)
  expect(Math.max(...stem.points.map(p => p[1]))).toBeLessThan(1)
})

test('a stem that seeks and clings finds a post beside it and climbs it; one that does not is only kept out of it', () => {
  const post = { id: 1, word: 'cylinder', shape: { pos: [0.2, 0, 0], radius: 0.05, height: 3 } }
  for (const pitch of [60, -60]) {
    const free = stemOf({ pitch }, [post])
    expect(nearest([post], b)(free.points[free.points.length - 1])!.gap).toBeGreaterThan(0.3)
  }
  const climber = stemOf({ pitch: 60, seek: 'gap < 0.5 ? 600 : 0', cling: 0.03 }, [post])
  const top = climber.points[climber.points.length - 1]
  expect(top[1]).toBeGreaterThan(1.2)
  expect(nearest([post], b)(top)!.gap).toBeLessThan(0.05)
})
