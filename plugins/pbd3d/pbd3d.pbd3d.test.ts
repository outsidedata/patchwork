// The word pbd3d delivers itself, grain: it checks its numbers, packs them in the order its GLSL reads them,
// and defines its contact.
import { expect, test } from 'vitest'
import { behaviors } from './pbd3d.pbd3d.ts'

const { grain } = behaviors()
const good = { still: 0.8, sliding: 0.6, cohesion: 0.2, reach: 0.01 }

test('grain passes good numbers, packs them, and defines grainContact', () => {
  expect(() => grain.check(good, 'g')).not.toThrow()
  expect(grain.pack(good)).toEqual([0.8, 0.6, 0.2, 0.01])
  expect(grain.glsl).toContain('vec3 grainContact(int m, int o, vec3 n, float gap, vec3 slip, float share)')
})

test('a missing, wrong or unknown number throws naming it', () => {
  expect(() => grain.check({ ...good, still: -1 }, 'g')).toThrow('g.still is -1, and it is the static friction')
  expect(() => grain.check({ still: 1, sliding: 1, cohesion: 0 }, 'g')).toThrow('g.reach is undefined')
  expect(() => grain.check({ ...good, wet: 1 }, 'g')).toThrow('g has wet, which it does not know')
})
