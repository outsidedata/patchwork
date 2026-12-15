// pbd3d's checks, its grid, its seeded fill, the materials' packing and the GLSL written from the table, with
// the word pbd3d delivers itself (`pbd3d.pbd3d.ts`).
import { expect, test } from 'vitest'
import { check, fill, gridOf, packMaterials, rolls, wordsGlsl, type Table } from './pbd3d.sim.ts'
import { behaviors } from './pbd3d.pbd3d.ts'

const table: Table = { words: Object.keys(behaviors()), behaviors: behaviors() }
const own = () => ({
  area: { at: [0, 0, 0], size: [4, 2, 4] }, max: 1000, gravity: [0, -9.8, 0], substep: 0.004, iterations: 4, most: 0.03, friction: 0.5, seed: 7,
  materials: { dirt: { colour: '#806040', vary: 0.2, rough: 0.9, density: 2000, size: [0.06, 0.1], grain: { still: 0.8, sliding: 0.6, cohesion: 0, reach: 0 } } },
  blocks: [{ material: 'dirt', at: [0, 0, 0], size: [0.5, 0.3, 0.4] }],
})

test('a whole world.pbd3d passes, and each wrong field throws naming it', () => {
  expect(check({ pbd3d: own() }, table).iterations).toBe(4)
  expect(() => check({}, table)).toThrow('pbd3d is listed, and the scene has no world.pbd3d')
  expect(() => check({ pbd3d: { ...own(), wind: 1 } }, table)).toThrow('world.pbd3d has wind, which pbd3d does not know')
  expect(() => check({ pbd3d: { ...own(), iterations: 2.5 } }, table)).toThrow('world.pbd3d.iterations is 2.5, and it is a whole number')
  const small = own(); small.materials.dirt.size = [0.02, 0.1]
  expect(() => check({ pbd3d: small }, table)).toThrow('the smallest is at least a third of the largest')
  const none = own(); (none.materials as any).goo = { colour: '#000000', vary: 0, rough: 0, density: 1, size: [0.1, 0.1], goo: {} }
  expect(() => check({ pbd3d: none }, table)).toThrow('pbd3d has no behavior for the material goo, of the word goo: no plugin world.pbd3d.mods.behaviors names delivers it')
  const bad = own(); bad.materials.dirt.grain.cohesion = 2
  expect(() => check({ pbd3d: bad }, table)).toThrow('world.pbd3d.materials.dirt.grain.cohesion is 2')
  const block = own(); block.blocks[0].material = 'clay'
  expect(() => check({ pbd3d: block }, table)).toThrow('world.pbd3d.blocks[0].material is "clay", which world.pbd3d.materials has none of')
})

test('the grid cell is the largest grain, and the grid reaches one cell past the area each side', () => {
  expect(gridOf(check({ pbd3d: own() }, table))).toEqual({ cell: 0.1, cells: [42, 22, 42], origin: [-2.1, -0.1, -2.1] })
})

test('a block is filled with grains of the sizes given, none overlapping, none in a row, the same for the same seed', () => {
  const s = check({ pbd3d: own() }, table)
  const b = s.blocks[0], m = s.materials.dirt
  const p = fill(b, m, rolls(7))
  expect(p).toEqual(fill(b, m, rolls(7)))
  expect(p.length / 4).toBe(5 * 3 * 4)
  const rs = [], xs = new Set<number>()
  for (let i = 0; i < p.length; i += 4) { rs.push(p[i + 3]); xs.add(p[i]) }
  expect(Math.min(...rs)).toBeGreaterThanOrEqual(0.03)
  expect(Math.max(...rs)).toBeLessThanOrEqual(0.05)
  expect(new Set(rs).size).toBe(rs.length)
  expect(xs.size).toBe(rs.length)
  for (let i = 0; i < p.length; i += 4) for (let j = i + 4; j < p.length; j += 4) {
    expect(Math.hypot(p[i] - p[j], p[i + 1] - p[j + 1], p[i + 2] - p[j + 2])).toBeGreaterThanOrEqual(p[i + 3] + p[j + 3] - 1e-9)
  }
})

test('each material is a row: linear colour and its word, density, vary and rough, then its word packed', () => {
  const { names, width, data } = packMaterials(check({ pbd3d: own() }, table), table)
  expect(names).toEqual(['dirt'])
  expect(width).toBe(3)
  expect(Array.from(data.slice(3, 7))).toEqual([0, 2000, Math.fround(0.2), Math.fround(0.9)])
  expect(Array.from(data.slice(8, 12))).toEqual([Math.fround(0.8), Math.fround(0.6), 0, 0])
})

test('the GLSL calls each word by its place', () => {
  const glsl = wordsGlsl(table)
  table.words.forEach((w, i) => expect(glsl).toContain(`if (word == ${i}) return ${w}Contact(m, o, n, gap, slip, share);`))
})
