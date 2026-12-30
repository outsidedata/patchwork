// A drone flown away from its pilot and back: what postprocess3d is told to draw on the way.
import { expect, test, vi } from 'vitest'
import { send, type Signal } from './drone3d.signal.ts'

test('the picture is clean beside the pilot, worse the farther the drone is, worst past its reach, and clean again back home', () => {
  const signal: Signal = { on: true, reach: 200, snow: 0.7, tear: 0.06, bleed: 0.012, chop: 0.12, every: 6, spell: 1.5 }
  const effect: Record<string, any> = { on: false }
  const plugins = { postprocess3d: { effect: () => effect }, wire: { scene: { world: { drone3d: { signal } } } } } as never
  const pilot = [10, 5, -20], clock = vi.spyOn(performance, 'now')
  // The most and the least of the signal lost over a minute with the drone `away` metres off, and the longest picture held.
  const seen = (away: number) => {
    const told = Array.from({ length: 600 }, (_, i) => {
      clock.mockReturnValue(i * 100)
      send(plugins, pilot, [pilot[0] + away * 0.6, pilot[1], pilot[2] + away * 0.8])
      return { ...effect }
    })
    return { least: Math.min(...told.map(e => e.loss)), most: Math.max(...told.map(e => e.loss)), chop: Math.max(...told.map(e => e.chop)) }
  }
  const [home, near, far, gone, back] = [0, 60, 120, 400, 0].map(seen)
  expect(home).toEqual({ least: 0, most: 0, chop: 0 })
  expect(near.least).toBeGreaterThan(0)
  expect(near.most).toBeGreaterThan(near.least) // it breaks up
  for (const k of ['least', 'most', 'chop'] as const) expect(far[k]).toBeGreaterThan(near[k])
  expect(gone).toEqual({ least: 1, most: 1, chop: 0.12 })
  expect(back).toEqual(home)
  expect(effect.on).toBe(true)
  send(plugins, pilot) // the camera on no drone
  expect(effect.on).toBe(false)
  clock.mockRestore()
})
