// terrain3d's mod for chasecamera3d, named by the scene's `world.chasecamera3d.mods.reach`. The page's
// `ground` is made of a real land of hills (terrain3d.sim.ts' own `landOf`), and a ball of 0.3 m is sent
// down and across it: it stops with its middle a radius over the ground, a line that never meets it goes
// the whole way, a start touching it is 0, a page whose field has not loaded stops nothing, and where the
// ground is erased nothing is in the way.
import { expect, test } from 'vitest'
import type { Plugins } from '#engine/browser.ts'
import { landOf, type Field } from './terrain3d.sim.ts'
import { reach } from './terrain3d.chasecamera3d.ts'

const base: Field = {
  program: { world: 600, hscale: 30, sea: 0.5, flood: false, out: 'hills', nodes: [{ id: 'hills', op: 'noise', kind: 'simplex', freq: 12, seed: 3 }] },
  analysis: { slopeStep: 1.5, curveStep: 4, positionRadius: 18, occlusionRadius: 30, occlusionSteps: 5, cliffProbe: 12, cliffSlope: 0.5, cliffDrop: 7, flatAngle: 0.03, records: 50000 },
  ground: { layers: [{ name: 'grass', map: 'grass', scale: 30 }] },
  surfaces: {},
  layers: [],
}
const hole: Field = {
  ...base,
  layers: [{ at: [0, 0], size: 64, px: 64, strokes: [{ verb: 'erase', radius: 20, hardness: 1, strength: 0, level: 0, surface: '', path: [[-10, 0], [10, 0]] }] }],
}
const k = { radius: 0.3, step: 2 }
const page = (field?: Field) => {
  const land = field && landOf(field)
  return { land, plugins: { terrain3d: { ground: land && { raw: (x: number, z: number) => land.raw(x, z) } } } as unknown as Plugins }
}
const unit = (v: number[]) => v.map(c => c / Math.hypot(v[0], v[1], v[2]))

test('a ball sent down and across the hills stops with its middle a radius over the ground, to a millimetre, and one that never meets it goes the whole way', () => {
  const { land, plugins } = page(base)
  const lines = [
    { from: [10, 80, -20], dir: [0, -1, 0] },
    { from: [-40, 60, 35], dir: unit([1, -0.4, 0.3]) },
    { from: [70, 50, 70], dir: unit([-0.8, -0.15, -0.5]) },
    // Low over the ground and nearly level, as a camera dragged along a hill is.
    { from: [0, land!.raw(0, 0) + 1.6, 0], dir: unit([1, -0.02, 0.2]) },
  ]
  for (const { from, dir } of lines) {
    const t = reach(plugins, from, dir, 400, k)
    expect(t).toBeLessThan(400)
    const at = from.map((c, i) => c + dir[i] * t)
    expect(Math.abs(at[1] - k.radius - land!.raw(at[0], at[2]))).toBeLessThan(1e-3)
  }
  expect(reach(plugins, [5, 90, 5], [0, 1, 0], 400, k)).toBe(400)
  // A line that is far enough short of the ground goes the whole of it.
  expect(reach(plugins, [10, 80, -20], [0, -1, 0], 20, k)).toBe(20)
})

test('a ball that starts touching the ground is stopped at once, and the ground is nothing before its field has loaded or where it is erased', () => {
  const { land, plugins } = page(base)
  expect(reach(plugins, [3, land!.raw(3, 4) + 0.2, 4], [0, 1, 0], 10, k)).toBe(0)
  expect(reach(page().plugins, [3, -500, 4], [0, -1, 0], 10, k)).toBe(10)
  const erased = page(hole)
  expect(erased.land!.raw(0, 0)).toBe(-1e9)
  expect(reach(erased.plugins, [0, 40, 0], [0, -1, 0], 100, k)).toBe(100)
})
