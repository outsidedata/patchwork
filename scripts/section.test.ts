import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { section } from './section.ts'

let lines: string[]
beforeEach(() => { lines = []; vi.spyOn(console, 'log').mockImplementation((...a) => { lines.push(a.join(' ')) }) })
afterEach(() => vi.restoreAllMocks())

const timed = (s: string) => s.replace(/\d+\.\d+s$/, '<s>s')

it('prints its start, what it prints, and its end with its time; an inner section one step in', async () => {
  const got = await section('outer', async () => {
    console.log('work')
    return section('inner', () => 7)
  })
  expect(got).toBe(7)
  expect(lines.map(timed)).toEqual([
    'Baking outer...',
    'work',
    '  Baking inner...',
    '  ...done baking inner in: <s>s',
    '...done baking outer in: <s>s',
  ])
})

it('prints failed for every open section, innermost first, and throws the error on', async () => {
  await expect(section('outer', () => section('inner', () => { throw new Error('no') }))).rejects.toThrow('no')
  expect(lines.map(timed)).toEqual([
    'Baking outer...',
    '  Baking inner...',
    '  ...failed baking inner after: <s>s',
    '...failed baking outer after: <s>s',
  ])
})

it('stands sections run at once at the same depth', async () => {
  await section('outer', () => Promise.all(['a', 'b'].map(n => section(n, () => new Promise(r => setTimeout(r, 5))))))
  expect(lines.filter(l => !l.includes('outer')).every(l => l.startsWith('  ') && !l.startsWith('    '))).toBe(true)
  expect(lines).toHaveLength(6)
})
