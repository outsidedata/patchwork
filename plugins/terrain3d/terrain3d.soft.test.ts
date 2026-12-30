// terrain3d's soft ground: how deep it lies, the firm ground under it, and that every mod that stands a thing on the
// land stands it there, while what looks at the land has its top.
import { expect, test } from 'vitest'
import { boot, type Scene, type W } from '#engine/engine.ts'
import type { Plugins } from '#engine/browser.ts'
import { firmAt, heightAt, land, type Field } from './terrain3d.sim.ts'
import { written } from '#plugins/loader/loader.sim.ts'
import * as walker from './terrain3d.walker.ts'
import * as box3d from './terrain3d.box3d.ts'
import * as shapes3d from './terrain3d.shapes3d.ts'
import * as nav3d from './terrain3d.nav3d.ts'
import * as ragdoll3d from './terrain3d.ragdoll3d.ts'

const SNOW = { depth: 0.2, recover: 120, edge: 0.03 }
const field = (soft: object | undefined, softStep: number | undefined = 1): Field => ({
  program: { world: 600, hscale: 10, sea: -1, flood: false, out: 'hills', nodes: [{ id: 'hills', op: 'noise', kind: 'simplex', freq: 12, seed: 3 }] },
  analysis: { slopeStep: 1.5, curveStep: 4, positionRadius: 18, occlusionRadius: 30, occlusionSteps: 5, cliffProbe: 12, cliffSlope: 0.5, cliffDrop: 7, flatAngle: 0.03, records: 50000, ...(softStep && { softStep }) },
  ground: { compose: 'stack', layers: [{ name: 'grass', map: 'grass', scale: 30 }, { name: 'snow', map: 'snow', scale: 6, where: [{ q: 'height', lo: 34, hi: 36 }], edge: 1, ...(soft && { soft }) }] },
  surfaces: {}, layers: [],
} as unknown as Field)
const spots = Array.from({ length: 400 }, (_, i) => [(i % 20) * 13 - 130, Math.floor(i / 20) * 13 - 130])

test('soft ground is as deep as its layer covers the land: none where there is no snow, all of it where it is all snow', () => {
  const l = land(field(SNOW))
  const got = spots.map(([x, z]) => ({ h: l.height(x, z), d: l.soft(x, z).depth, firm: l.raw(x, z) - l.firm(x, z) }))
  got.forEach(g => expect(g.firm).toBeCloseTo(g.d, 9))
  const low = got.filter(g => g.h < 33.5), high = got.filter(g => g.h > 36.5)
  expect(low.length).toBeGreaterThan(10)
  expect(high.length).toBeGreaterThan(10)
  low.forEach(g => expect(g.d).toBe(0))
  high.forEach(g => expect(g.d).toBeCloseTo(0.2, 6))
  const [x, z] = spots[got.findIndex(g => g.h > 36.5)]
  expect(l.soft(x, z).recover).toBeCloseTo(120)
  expect(l.soft(x, z).edge).toBeCloseTo(0.03)
})

test('a land with no soft layer is firm everywhere, its height untouched', () => {
  const l = land(field(undefined, undefined)), soft = land(field(SNOW))
  expect(l.softens).toBe(false)
  for (const [x, z] of spots) { expect(l.firm(x, z)).toBe(l.raw(x, z)); expect(soft.height(x, z)).toBe(l.height(x, z)) }
})

test('a wrong soft number, and soft ground with no softStep, are named', () => {
  expect(() => land(field({ ...SNOW, depth: 0 }))).toThrow('soft depth 0 is not above 0')
  expect(() => land(field({ ...SNOW, recover: -1 }))).toThrow('soft recover -1 is not above 0')
  expect(() => land({ ...field(SNOW), analysis: { ...field(SNOW).analysis, softStep: undefined } })).toThrow('ground layer snow is soft, and analysis softStep undefined is not a number of metres above 0')
})

test('what stands on the land is stood on the firm ground, and what looks at the land has its top', () => {
  const url = '/terrain3d-soft-test/land.json', f = field(SNOW), l = land(f)
  written(url, JSON.stringify(f))
  let w!: W
  const truth = boot({
    world: { loader: { assets: { land: { type: 'json', url, preload: true } } }, terrain3d: { field: 'land' }, box3d: { chunk: { count: 2, cell: 1 } } },
    prefabs: { engine: { dt: 1 / 60 }, probe: {} }, actors: [{ is: 'probe' }], plugins: [], seats: 1,
  } as unknown as Scene, { probe: { before(_me, _dt, it) { w = it } } })
  truth.step(1 / 60)
  const [x, z] = spots.find(([a, b]) => l.height(a, b) > 36.5)!
  const firm = l.raw(x, z) - 0.2
  expect(walker.height(w, x, z)).toBeCloseTo(firm, 6)
  expect(shapes3d.height(w, x, z)).toBeCloseTo(firm, 6)
  expect(nav3d.height(w, x, z)).toBeCloseTo(firm, 6)
  const { pos, shapes } = box3d.ground(w, [x, z]), { heights } = (shapes[0] as { heightField: { heights: number[] } }).heightField
  expect(pos[1] + heights[0]).toBeCloseTo(firm, 6)
  expect(heightAt(w, x, z)).toBe(l.height(x, z))
  expect(firmAt(w, x, z)).toBeCloseTo(firm, 6)
  const ground = { height: l.height, soft: l.soft, softens: () => l.softens }
  const plugins = { terrain3d: { ground } } as unknown as Plugins
  expect(ragdoll3d.land(plugins)!.height(x, z)).toBeCloseTo(firm, 6)
  expect(ragdoll3d.land(plugins)).toBe(ragdoll3d.land(plugins))
})
