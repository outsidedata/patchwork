// A view stands in the thing's own frame; a thing is offered seat by seat, reached across the ground where its offer
// says so, let go of once out of reach, and held by the first seat using it until the last has left. A use from
// walking up to leaving is proven on a booted game, the tavern of games/demo_closeup3d (`demo_closeup3d.sim.test.ts`).
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from 'vitest'
import type { Row, W } from '#engine/engine.ts'
import { prepare } from '#addons/scenemanager/scenemanager.addon.ts'
import { busy, leave, nearest, step, use, using, viewOf } from './closeup3d.sim.ts'

test('a view is in the thing\'s frame: ahead is the way it faces, right is to its right', () => {
  // facing +x (yaw π/2), a camera 2 m ahead and 1 m right stands at +2 x and −1 z
  const v = viewOf([10, 0, 5], Math.PI / 2, { pos: [1, 1.5, 2], look: [0, 1, 0], fov: 40 })
  expect(v.eye.map(n => +n.toFixed(6))).toEqual([12, 1.5, 4])
  expect(v.look.map(n => +n.toFixed(6))).toEqual([10, 1, 5])
})

// The rest is on a world of two seats and the things a word of the test's own delivers, `probe`: its rows are the
// `thing` rows, one is on offer to every seat or, with `only`, to the seat of that id, and each of `held`, `open`,
// `close` and `freed` is written in the thing's `log`.
const dir = mkdtempSync(join(tmpdir(), 'closeup3d-'))
mkdirSync(join(dir, 'plugins', 'probe'), { recursive: true })
writeFileSync(join(dir, 'plugins', 'probe', 'probe.closeup3d.ts'), `
export const behaviors = () => ({
  probe: {
    rows: (_n, w) => w.all('thing'),
    offered: (row, _w, _n, by) => row.data.only === undefined || row.data.only === by.id,
    held: row => { row.data.log.push('held') },
    open: (row, _w, _n, by) => { row.data.log.push('open ' + by.id) },
    close: (row, _w, _n, by) => { row.data.log.push('close ' + by.id) },
    freed: row => { row.data.log.push('freed') },
  },
})
`)
const VIEW = { pos: [0, 1, 2], look: [0, 1, 0], fov: 40 }
async function made(offer: Record<string, unknown>, things: Record<string, unknown>[]) {
  const world = {
    closeup3d: { offers: [{ probe: {}, reach: 1.5, prompt: 'Use', lift: 2, view: VIEW, ease: 0.5, curve: 'linear', ...offer }], look: {}, mods: { behaviors: ['probe'] } },
    shipped: { plugins: ['probe'] },
    scenemanager: { home: pathToFileURL(dir + '/').href },
  }
  await prepare({}, [], world)
  const seat = (id: number) => ({ id, kind: 'player', data: { pos: [0, 0, 0], closeup3d: { near: null, open: null } } }) as unknown as Row
  const rows = [seat(1), seat(2), ...things.map((data, i) => ({ id: 10 + i, kind: 'thing', data: { yaw: 0, log: [], ...data } }) as unknown as Row)]
  const w = { world, all: (kind: string) => rows.filter(r => r.kind === kind), get: (id: number) => rows.find(r => r.id === id) } as unknown as W
  return { w, rows, a: rows[0], b: rows[1], thing: rows[2] }
}

test('a thing a word offers to one seat is near that seat alone, and the further thing on offer is the one used', async () => {
  const { w, a, b, thing } = await made({}, [{ pos: [0.5, 0, 0], only: 1 }, { pos: [1, 0, 0] }])
  expect(nearest(a, w)?.thing).toBe(thing.id)
  expect(nearest(b, w)?.thing).toBe(11)
  step(b, w, 0.1)
  expect(b.data.closeup3d.near.thing).toBe(11)
  expect(use(b, w)).toBe(true)
  expect(using(b)).toBe(11)
})

test('a use a word turns down never opens', async () => {
  const { w, b, thing } = await made({}, [{ pos: [0.5, 0, 0], only: 1 }])
  expect(use(b, w)).toBe(false)
  expect(b.data.closeup3d).toEqual({ near: null, open: null })
  expect(busy(b)).toBe(false)
  expect(thing.data.log).toEqual([])
})

test('an offer whose reach is across the ground reaches a thing under the seat; one that says nothing counts the height', async () => {
  const across = await made({ ground: true }, [{ pos: [1, 0, 0] }])
  across.a.data.pos = [0, 2, 0]
  expect(nearest(across.a, across.w)?.thing).toBe(across.thing.id)
  const through = await made({}, [{ pos: [1, 0, 0] }])
  through.a.data.pos = [0, 2, 0]
  expect(nearest(through.a, through.w)).toBe(null)
})

test('a use eases out once the thing is out of the offer\'s reach', async () => {
  const { w, a, thing } = await made({}, [{ pos: [1, 0, 0] }])
  use(a, w)
  step(a, w, 0.1)
  expect(a.data.closeup3d.open.phase).toBe('in')
  thing.data.pos = [4, 0, 0]
  step(a, w, 0.1)
  expect(a.data.closeup3d.open.phase).toBe('out')
  expect(using(a)).toBe(null)
  expect(thing.data.log).toEqual(['held', 'open 1', 'close 1', 'freed'])
  for (let i = 0; i < 10; i++) step(a, w, 0.1)
  expect(a.data.closeup3d.open).toBe(null)
})

test('leaving with no use open, or one easing out, changes nothing', async () => {
  const { w, a, thing } = await made({}, [{ pos: [1, 0, 0] }])
  const was = a.data.closeup3d
  leave(a, w)
  expect(a.data.closeup3d).toBe(was)
  use(a, w)
  leave(a, w)
  const out = a.data.closeup3d
  leave(a, w)
  expect(a.data.closeup3d).toBe(out)
  expect(thing.data.log).toEqual(['held', 'open 1', 'close 1', 'freed'])
})

test('a thing two seats use is held once, and freed when the last of them leaves', async () => {
  const { w, a, b, thing } = await made({}, [{ pos: [1, 0, 0] }])
  use(a, w)
  use(b, w)
  expect(thing.data.log).toEqual(['held', 'open 1', 'open 2'])
  leave(a, w)
  expect(thing.data.log).toEqual(['held', 'open 1', 'open 2', 'close 1'])
  expect(using(b)).toBe(thing.id)
  leave(b, w)
  expect(thing.data.log).toEqual(['held', 'open 1', 'open 2', 'close 1', 'close 2', 'freed'])
})
