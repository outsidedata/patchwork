// A plant put together from its words: a game's words mod adds a growth word plants3d has not got and replaces one it
// has, and the plant grows as the game's word says.
import { expect, test } from 'vitest'
import { grow } from './plants3d.rules.ts'
import { joined, plantOf, type Grows } from './plants3d.words.ts'
import type { Sheet } from './plants3d.sim.ts'

// a shoot that makes `n.nodes` internodes, each `n.length` long
const shoot = (symbol: string): Grows => n => ({
  seed: 'A(k:0)',
  step: 1,
  year: 360,
  stump: 'X',
  rules: [{ of: 'A', if: `k < ${n.nodes}`, to: `${symbol}(l:${n.length}) A(k:k + 1)` }],
  draw: { [symbol]: { stem: { length: 'l', radius: 0.01, colour: "'#000000'" } } },
})

const sheet: Sheet = {
  jobs: {},
  weaknesses: {},
  plants: {
    reed: { pictures: {}, words: { reeds: { nodes: 3, length: 0.2 } }, weaknesses: [], states: {} },
    vine: { pictures: {}, words: { canes: { nodes: 2, length: 0.1 } }, weaknesses: [], states: {} },
  },
}
const mod = joined([{ grows: { reeds: shoot('R'), canes: shoot('C') }, jobs: {} }])
const symbols = (s: { s: string }[]) => s.map(m => m.s).join('')

test("a game's word plants3d has not got grows its plant", () => {
  expect(symbols(grow(plantOf(sheet, 'test', 'reed', mod), 10, [], []))).toBe('RRRA')
})

test("a game's word of the same name as plants3d's takes its place", () => {
  expect(symbols(grow(plantOf(sheet, 'test', 'vine', mod), 10, [], []))).toBe('CCA')
})
