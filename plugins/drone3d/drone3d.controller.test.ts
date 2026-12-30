// The five types of rates, against Betaflight's own functions (rc.c, compiled and run on the same numbers).
import { expect, test } from 'vitest'
import { RATES } from './drone3d.controller.ts'

test.each([
  ['betaflight', { rate: 1.2, super: 0.72, expo: 0.3 }, 138.28, 857.14],
  ['raceflight', { rate: 370, acro: 80, expo: 50 }, 161.88, 666],
  ['kiss', { rate: 1.1, super: 0.65, curve: 0.25 }, 132.41, 628.57],
  ['actual', { center: 180, max: 950, expo: 0.54 }, 185.05, 950],
  ['quick', { rate: 1.05, max: 800, expo: 0.4 }, 141.53, 800],
])('%s rates turn as fast at half stick and at full as they do in Betaflight', (type, own, half, full) => {
  expect(RATES[type](own as never, 0.5)).toBeCloseTo(half, 1)
  expect(RATES[type](own as never, 1)).toBeCloseTo(full, 1)
  expect(RATES[type](own as never, -1)).toBeCloseTo(-full, 1)
})
