// box3dvehicle's tyre for imprint3d: its tread laid out flat.
import { expect, test } from 'vitest'
import { tyre } from './box3dvehicle.imprint3d.ts'

test('a tyre\'s print is a lug and a gap to a length of it, the lugs the same both sides, its shoulders rounded off', () => {
  const s = tyre(0.42, 0.32, { blocks: 22, depth: 0.032, angle: 0.4 })
  expect(s.length).toBeCloseTo((2 * Math.PI * 0.42) / 22)
  expect(s.width).toBe(0.32)
  expect(s.under(0.5, 0.225)).toBe(0)
  expect(s.under(0, 0.225)).toBeCloseTo(0.032)
  expect(s.under(0.5, 0)).toBeCloseTo(0.032)
  for (let u = 0.05; u < 1; u += 0.1) for (let v = 0.05; v < 0.5; v += 0.1) expect(s.under(u, v)).toBe(s.under(u, -v))
  expect(s.under(0, 0.5)).toBeGreaterThan(0.05)
  // a lug leans back from the middle out: its outer end is behind its inner
  const middle = (v: number) => { const on = Array.from({ length: 200 }, (_, i) => i / 200).filter(u => s.under(u, v) === 0); return on.reduce((a, b) => a + b, 0) / on.length }
  expect(middle(0.32)).toBeLessThan(middle(0.12))
})

test('a tyre with no tread leaves a smooth rut', () => {
  const s = tyre(0.4, 0.3)
  expect(s.under(0.1, 0)).toBe(0)
  expect(s.under(0.7, 0.2)).toBe(0)
})
