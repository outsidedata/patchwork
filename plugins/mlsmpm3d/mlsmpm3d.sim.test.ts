// mlsmpm3d's checks, its blocks' fill, the materials' packing and the GLSL written from the table, with the
// table of the words mlsmpm3d delivers itself (`mlsmpm3d.mlsmpm3d.ts`).
import { expect, test } from 'vitest'
import { check, fill, gridOf, packMaterials, wordsGlsl, type Table } from './mlsmpm3d.sim.ts'
import { behaviors } from './mlsmpm3d.mlsmpm3d.ts'

const table: Table = { words: Object.keys(behaviors()), behaviors: behaviors() }
const own = () => ({
  area: { at: [0, 0, 0], size: [4, 2, 4] }, cell: 0.25, max: 1000, spacing: 0.125, gravity: [0, -9.8, 0],
  substep: 0.002, most: 0.03, friction: 0.5, size: 0.1,
  materials: { dirt: { colour: '#806040', density: 2000, sand: { E: 3e5, nu: 0.3, friction: 35, cohesion: 0 } } },
  blocks: [{ material: 'dirt', at: [0, 0, 0], size: [0.5, 0.25, 0.25] }],
})

test('a whole world.mlsmpm3d passes, and each wrong field throws naming it', () => {
  expect(check({ mlsmpm3d: own() }, table).cell).toBe(0.25)
  expect(() => check({}, table)).toThrow('mlsmpm3d is listed, and the scene has no world.mlsmpm3d')
  expect(() => check({ mlsmpm3d: { ...own(), wind: 1 } }, table)).toThrow('world.mlsmpm3d has wind, which mlsmpm3d does not know')
  expect(() => check({ mlsmpm3d: { ...own(), cell: 0 } }, table)).toThrow('world.mlsmpm3d.cell is 0')
  expect(() => check({ mlsmpm3d: { ...own(), cell: 1 } }, table)).toThrow('it needs at least 6 along each')
  expect(() => check({ mlsmpm3d: { ...own(), max: 1.5 } }, table)).toThrow('a whole number of particles')
  const two = own(); (two.materials.dirt as any).mud = { E: 1, nu: 0.1, yield: 1 }
  expect(() => check({ mlsmpm3d: two }, table)).toThrow('world.mlsmpm3d.materials.dirt gives sand, mud, and a material gives one word')
  const none = own(); (none.materials as any).goo = { colour: '#000000', density: 1, goo: {} }
  expect(() => check({ mlsmpm3d: none }, table)).toThrow('mlsmpm3d has no behavior for the material goo, of the word goo: no plugin world.mlsmpm3d.mods.behaviors names delivers it')
  const bad = own(); bad.materials.dirt.sand.friction = 95
  expect(() => check({ mlsmpm3d: bad }, table)).toThrow('world.mlsmpm3d.materials.dirt.sand.friction is 95')
  const block = own(); block.blocks[0].material = 'clay'
  expect(() => check({ mlsmpm3d: block }, table)).toThrow('world.mlsmpm3d.blocks[0].material is "clay", which world.mlsmpm3d.materials has none of')
})

test('the grid starts two cells outside the corner of the area, a cell per cell metres rounded up, and two more each side', () => {
  const s = check({ mlsmpm3d: own() }, table)
  expect(gridOf(s)).toEqual({ cells: [20, 12, 20], origin: [-2.5, -0.5, -2.5] })
})

test('a block is filled every spacing metres, half a spacing in from its sides', () => {
  const p = fill({ material: 'dirt', at: [0, 1, 0], size: [0.5, 0.25, 0.25] }, 0.125)
  expect(p.length / 3).toBe(4 * 2 * 2)
  expect(p.slice(0, 3)).toEqual([-0.1875, 1.0625, -0.0625])
})

test('each material is a row: linear colour and its word, its density, then its word packed', () => {
  const s = check({ mlsmpm3d: own() }, table)
  const { names, width, data } = packMaterials(s, table)
  expect(names).toEqual(['dirt'])
  expect(width).toBe(3)
  expect(data[3]).toBe(table.words.indexOf('sand'))
  expect(data[4]).toBe(2000)
  expect(data[8]).toBe(3e5)
  const sin = Math.sin(35 * Math.PI / 180)
  expect(data[10]).toBeCloseTo(Math.sqrt(2 / 3) * 2 * sin / (3 - sin))
  expect(data[0]).toBeCloseTo(((128 / 255 + 0.055) / 1.055) ** 2.4)
})

test('the GLSL calls each word by its place, and nothing for a place no word has', () => {
  const glsl = wordsGlsl(table)
  table.words.forEach((w, i) => {
    expect(glsl).toContain(`if (word == ${i}) { ${w}Plastic(S, p, m); return; }`)
    expect(glsl).toContain(`if (word == ${i}) return ${w}Stress(U, S, V, p, m);`)
  })
  expect(glsl).toContain('return mat3(0.0);')
})
