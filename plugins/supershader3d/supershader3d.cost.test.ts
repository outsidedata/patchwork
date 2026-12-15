import { expect, test } from 'vitest'
import { checkedCost, edges, idLine, median, OURS, ranked, VERT, type CostSettings } from './supershader3d.cost.ts'
import type { Looks } from './supershader3d.plugin.ts'

const GOOD: CostSettings = {
  scale: [1, 10], overdraw: [0, 30], triangles: [1, 24],
  colours: [[0, 0, 0.3], [1, 0, 0]], other: [0.3, 0.3, 0.3], unmeasured: [1, 0, 1], empty: [0, 0, 0],
  measure: { size: 512, draws: 32, rounds: 3, distance: 4, perFrame: 1 },
}

const LOOKS = {
  vertexPars: 'attribute float lookId;\nflat varying float vLookId;\n',
  vertexMain: 'vLookId = lookId;\n',
} as Looks

test('a scene with no cost, or a cost missing a number, throws naming it', () => {
  expect(() => checkedCost(undefined)).toThrow('lookCost needs world.supershader3d.cost')
  expect(() => checkedCost({ ...GOOD, scale: [5, 2] })).toThrow('cost scale [5,2]')
  expect(() => checkedCost({ ...GOOD, triangles: [24, 1] })).toThrow('cost triangles')
  expect(() => checkedCost({ ...GOOD, colours: [[0, 0, 0]] })).toThrow('cost colours')
  expect(() => checkedCost({ ...GOOD, measure: { ...GOOD.measure, draws: 0 } })).toThrow('measure draws 0')
  expect(checkedCost(GOOD)).toBe(GOOD)
})

test('the list is most costly first, the unmeasured last', () => {
  const r = ranked({ state: 'done', materials: [
    { name: 'a', look: 'a', call: 'solid', ms: 2 }, { name: 'b', look: 'b', call: 'solid' }, { name: 'c', look: 'c', call: 'relief', ms: 7 },
  ] })
  expect(r.map(m => m.name)).toEqual(['c', 'a', 'b'])
  expect(median([5, 1, 3])).toBe(3)
})

test('each vertex has the mean length of the edges meeting at it', () => {
  // a right triangle, sides 3, 4 and 5
  const p = [[0, 0, 0], [3, 0, 0], [0, 4, 0]]
  const pos = { count: 3, getX: (i: number) => p[i][0], getY: (i: number) => p[i][1], getZ: (i: number) => p[i][2] }
  expect([...edges(pos, [0, 1, 2])]).toEqual([3.5, 4, 4.5])
})

test('the pass reads the looks\' own vLookId and carries the edge from the vertex side', () => {
  expect(idLine(LOOKS)).toBe('flat varying float vLookId;')
  expect(OURS(LOOKS)).toContain('flat varying float vLookId;')
  const v = VERT(LOOKS)
  expect(v).toContain('attribute float costEdge;')
  expect(v.indexOf('cEdge = costEdge * cScale;')).toBeGreaterThan(v.indexOf('glView = mvPosition.xyz;'))
})
