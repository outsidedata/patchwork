// npc3d's `npc` word of closeup3d: an NPC attends from the first seat using it until the last has left.
import { expect, test } from 'vitest'
import type { Row, W } from '#engine/engine.ts'
import { behaviors } from './npc3d.closeup3d.ts'

test('the first seat using an NPC starts its attend key, a seat\'s own use starts nothing, and the last one leaving starts its leave key', () => {
  const calls: unknown[][] = []
  const w = { call: (row: Row, ...rest: unknown[]) => calls.push([row.id, ...rest]) } as unknown as W
  const npc = { id: 7, kind: 'barmaid', data: {} } as unknown as Row
  const seat = { id: 1, kind: 'player', data: { pos: [0, 0, 0] } } as unknown as Row
  const n = { attend: 'listen', leave: 'loiter', face: false }
  const word = behaviors().npc
  word.held!(npc, w, n)
  expect(calls).toEqual([[7, 'force', -1, 'listen']])
  word.open!(npc, w, n, seat)
  expect(calls.length).toBe(1)
  expect(word.close).toBe(undefined)
  word.freed!(npc, w, n)
  expect(calls[1]).toEqual([7, 'force', -1, 'loiter'])
})
