// The words mlsmpm3d delivers itself: snow, sand and mud, each checking its numbers, packing them in the
// order its GLSL reads them, and defining its two functions.
import { expect, test } from 'vitest'
import { behaviors } from './mlsmpm3d.mlsmpm3d.ts'

const words = behaviors()
const good: Record<string, Record<string, number>> = {
  snow: { E: 1.4e5, nu: 0.2, thetaC: 0.025, thetaS: 0.0075, xi: 10 },
  sand: { E: 3.5e5, nu: 0.3, friction: 35, cohesion: 0 },
  mud: { E: 2e5, nu: 0.3, yield: 1500 },
}

test('each word passes good numbers, packs its size, and defines its Plastic and Stress', () => {
  for (const [w, b] of Object.entries(words)) {
    expect(() => b.check(good[w], w)).not.toThrow()
    expect(b.pack(good[w]).length).toBe(b.size)
    expect(b.glsl).toContain(`void ${w}Plastic(inout vec3 S, inout float p, int m)`)
    expect(b.glsl).toContain(`mat3 ${w}Stress(mat3 U, vec3 S, mat3 V, float p, int m)`)
  }
})

test('a missing, wrong or unknown number throws naming it', () => {
  expect(() => words.snow.check({ ...good.snow, nu: 0.5 }, 'm.snow')).toThrow("m.snow.nu is 0.5, and it is Poisson's ratio")
  expect(() => words.sand.check({ E: 1, nu: 0.3, friction: 30 }, 'm.sand')).toThrow('m.sand.cohesion is undefined')
  expect(() => words.mud.check({ ...good.mud, viscosity: 1 }, 'm.mud')).toThrow('m.mud has viscosity, which it does not know')
})

test('sand packs its friction angle as the Drucker-Prager slope', () => {
  const s = Math.sin(30 * Math.PI / 180)
  expect(words.sand.pack({ ...good.sand, friction: 30 })[2]).toBeCloseTo(Math.sqrt(2 / 3) * 2 * s / (3 - s))
})
