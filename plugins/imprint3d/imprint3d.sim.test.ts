// imprint3d's server half: the grounds file's check, a block of ground read off a land, and how far a point is
// pressed.
import { expect, test } from 'vitest'
import { BLOCK, check, fill, pressedTo, shareStep, windowOf, type Answers, type Imprint3d } from './imprint3d.sim.ts'

const file = (): Imprint3d => ({
  budget: 4, reach: 16, fade: 4, share: 0.5,
  grounds: { snow: { rules: [{ q: 'layer:snow', lo: 0.2, hi: 0.8 }], depth: 0.18, soft: 1, recover: 120 } },
})

test('a grounds file of right numbers passes, and the first wrong number is named', () => {
  expect(() => check(file())).not.toThrow()
  const f = file(); f.grounds.snow.depth = 0
  expect(() => check(f)).toThrow('imprint3d ground snow depth 0 is not a number of metres above 0')
  const g = file(); g.fade = 20
  expect(() => check(g)).toThrow('imprint3d fade 20 is not a number of metres above 0, at most its reach 16')
  const h = file(); h.grounds.snow.soft = 1.5
  expect(() => check(h)).toThrow('imprint3d ground snow soft 1.5 is not a whole number of lattice points at or above 0')
})

test('a block holds the land\'s heights and each ground\'s share, and none where the land is erased', () => {
  const land: Answers = {
    height: (x, z) => (x < 1 ? -1e9 : x + z),
    cover: () => 1,
    ramp: (_r, x) => (x < 2 ? 0.5 : 1),
    rules: list => list,
  }
  const f = fill(land, 0, 0, 0.5, [[{ q: 'layer:snow', lo: 0, hi: 1 }]], 1)
  expect(f.heights).toHaveLength(BLOCK * BLOCK)
  expect(f.heights[0]).toBe(-1e9)
  expect(f.keeps[0]).toBe(0)
  expect(f.heights[2]).toBe(1)
  expect(f.keeps[2]).toBe(0.5)
  expect(f.keeps[4]).toBe(1)
})

test('a share read every few points is blended between them, and the height read at every point', () => {
  const asked: number[] = []
  const land: Answers = {
    height: (x, z) => x + z,
    cover: () => 1,
    ramp: (_r, x) => { asked.push(x); return Math.min(1, x / 16) },
    rules: list => list,
  }
  const f = fill(land, 0, 0, 0.5, [[{ q: 'height', lo: 0, hi: 1 }]], 8)
  expect(asked).toHaveLength(5 * 5)
  expect(f.heights[3]).toBe(1.5)
  expect(f.keeps[0]).toBe(0)
  expect(f.keeps[8]).toBeCloseTo(0.25)
  expect(f.keeps[4]).toBeCloseTo(0.125)
  expect(shareStep(0.5, 0.0625)).toBe(8)
  expect(shareStep(0.01, 0.0625)).toBe(1)
})

test('the window holds every point within reach of a camera anywhere in its middle block', () => {
  const { blocks, half } = windowOf(0.0625, 16)
  expect(blocks).toBe(2 * half + 1)
  expect((half - 1) * BLOCK * 0.0625).toBeGreaterThanOrEqual(16)
})

test('a point is pressed to the underside, no deeper than the ground is thick, and never less than it is', () => {
  expect(pressedTo(10.05, 10.18, 0.18, 0)).toBeCloseTo(0.13)
  expect(pressedTo(9.5, 10.18, 0.18, 0)).toBeCloseTo(0.18)
  expect(pressedTo(10.15, 10.18, 0.18, 0.1)).toBeCloseTo(0.1)
})
