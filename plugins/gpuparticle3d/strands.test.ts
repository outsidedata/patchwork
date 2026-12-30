import { expect, test } from 'vitest'
import { Strands } from './strands.ts'

const link = (links: Float32Array, slot: number) => [...links.slice(slot * 4, slot * 4 + 3)]
const every = () => 0.02

test('a strip joins its particles in the order they were thrown, whatever slots they have, and breaks where throwing stopped', () => {
  const s = new Strands(), fx = {}
  s.join(fx, 0, 5, 1)
  s.join(fx, 0, 2, 1.02)
  s.join(fx, 0, 7, 1.5)
  s.join(fx, 0, 0, 1.5)
  // aged at its birth, so it is older than those thrown before it
  s.join(fx, 0, 3, 1.04)
  const l = s.links(every)
  expect(l.length).toBe(32)
  expect(link(l, 5)).toEqual([-1, 2, 1])
  expect(link(l, 2)).toEqual([5, 3, 1])
  expect(link(l, 3)).toEqual([2, 7, 0])
  expect(link(l, 7)).toEqual([3, 0, 1])
  expect(link(l, 0)).toEqual([7, -1, 0])
  // an `every` of now that spans the gap joins it
  expect(link(s.links(() => 0.25), 3)).toEqual([2, 7, 1])
})

test('a particle that dies leaves its neighbours to each other, and its slot is the next strip\'s alone; two effects and two layers are strips of their own', () => {
  const s = new Strands(), a = {}, b = {}
  s.join(a, 0, 0, 1)
  s.join(a, 0, 1, 1.02)
  s.join(a, 0, 2, 1.04)
  s.links(every)
  expect(s.changed).toBe(false)
  s.leave(9)
  expect(s.changed).toBe(false)
  s.leave(1)
  expect(s.changed).toBe(true)
  s.join(b, 0, 1, 1.05)
  s.join(a, 90, 3, 1.05)
  const l = s.links(every)
  expect(link(l, 0)).toEqual([-1, 2, 1])
  expect(link(l, 2)).toEqual([0, -1, 0])
  expect(link(l, 1)).toEqual([-1, -1, 0])
  expect(link(l, 3)).toEqual([-1, -1, 0])
})
