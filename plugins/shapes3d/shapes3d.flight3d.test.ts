// shapes3d's mod for flight3d: the air rises in an updraft's cylinder, and nowhere else.
import { expect, test } from 'vitest'
import type { W } from '#engine/engine.ts'
import { updrafts } from './shapes3d.flight3d.ts'

const kinds = {
  updraft: { shape: { cylinder: { radius: 200, height: 3000 } }, data: { flight3d: { rise: 30 } } },
  mast: { shape: { cylinder: { radius: 200, height: 3000 } } },
}
const rows = [{ id: 1, kind: 'updraft', data: { pos: [0, 100, -1500] } }, { id: 2, kind: 'mast', data: { pos: [0, 100, 1500] } }]
const w = { world: { shapes3d: { kinds } }, all: (kind: string) => rows.filter(r => r.kind === kind) } as unknown as W

test('the air rises inside the updraft, and is still beside it, over it, under it and in a shape that is none', () => {
  expect(updrafts(w, [150, 1500, -1500])).toBe(30)
  expect(updrafts(w, [250, 1500, -1500])).toBe(0)
  expect(updrafts(w, [0, 3200, -1500])).toBe(0)
  expect(updrafts(w, [0, 50, -1500])).toBe(0)
  expect(updrafts(w, [0, 1500, 1500])).toBe(0)
})
