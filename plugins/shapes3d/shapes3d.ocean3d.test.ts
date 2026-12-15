// shapes3d's mod for ocean3d: the things a page is handed of the shapes in its sea, and each word's pack and span.
import { expect, test } from 'vitest'
import type { Plugins } from '#engine/browser.ts'
import { behaviors, things } from './shapes3d.ocean3d.ts'

test('things hands each box, cylinder, plane and hyperplane where its row has it, and no space', () => {
  const world = {
    shapes3d: {
      kinds: {
        pile: { shape: { cylinder: { radius: 0.5, height: 6 } } },
        crate: { shape: { box: { size: [2, 1, 4] } } },
        ramp: { shape: { plane: { size: [6, 14], tilt: 0.2 } } },
        hatch: { shape: { hyperplane: { size: [2, 3] } } },
        berth: { shape: { box: { size: [4, 2, 4] } }, activities: ['moor'] },
      },
    },
  }
  const rows = [
    { id: 1, kind: 'pile', data: { pos: [-7, -3, 18], yaw: 0 } },
    { id: 2, kind: 'crate', data: { pos: [3, -0.5, 16], yaw: 0.4 } },
    { id: 3, kind: 'ramp', data: { pos: [-1, 0, 42], yaw: 0 } },
    { id: 4, kind: 'hatch', data: { pos: [0, 1, 0], rot: [0, 0, 0, 1] } },
    { id: 5, kind: 'berth', data: { pos: [0, 0, 0], yaw: 0 } },
  ]
  expect(things({ wire: { scene: { world }, rows } } as unknown as Plugins)).toEqual([
    { cylinder: { pos: [-7, -3, 18], radius: 0.5, height: 6 } },
    { box: { pos: [3, -0.5, 16], size: [2, 1, 4], yaw: 0.4 } },
    { plane: { pos: [-1, 0, 42], size: [6, 14], yaw: 0, slope: Math.tan(0.2) } },
    { hyperplane: { pos: [0, 1, 0], size: [2, 3], rot: [0, 0, 0, 1] } },
  ])
})

test('each word packs its numbers as they stand, and its span is a circle that holds it and its lowest and highest y', () => {
  const b = behaviors()
  expect(Object.keys(b)).toEqual(['box', 'cylinder', 'plane', 'hyperplane'])
  const box = { pos: [3, -0.5, 16], size: [2, 1, 4], yaw: 0.4 }
  expect(b.box.pack(box)).toEqual([3, -0.5, 16, 2, 1, 4, 0.4])
  expect(b.box.span(box)).toEqual({ at: [3, 16], radius: Math.hypot(2, 4) / 2, low: -0.5, high: 0.5 })
  const cylinder = { pos: [-7, -3, 18], radius: 0.5, height: 6 }
  expect(b.cylinder.pack(cylinder)).toEqual([-7, -3, 18, 0.5, 6])
  expect(b.cylinder.span(cylinder)).toEqual({ at: [-7, 18], radius: 0.5, low: -3, high: 3 })
  // a ramp 14 m long on the ground rising 0.5 a metre: its ends 3.5 m under and over its middle
  const plane = { pos: [-1, 0, 42], size: [6, 14], yaw: 0, slope: 0.5 }
  expect(b.plane.pack(plane)).toEqual([-1, 0, 42, 6, 14, 0, 0.5])
  expect(b.plane.span(plane)).toEqual({ at: [-1, 42], radius: Math.hypot(6, 14) / 2, low: -3.5, high: 3.5 })
  // a face 2 across and 3 long stood on its long edge, turned a quarter about z: its x runs straight up
  const h = Math.SQRT1_2
  const hyperplane = { pos: [0, 1, 0], size: [2, 3], rot: [0, 0, h, h] }
  expect(b.hyperplane.pack(hyperplane)).toEqual([0, 1, 0, 2, 3, 0, 0, h, h])
  const span = b.hyperplane.span(hyperplane)
  expect(span.at).toEqual([0, 0])
  expect(span.low).toBeCloseTo(0, 12)
  expect(span.high).toBeCloseTo(2, 12)
})
