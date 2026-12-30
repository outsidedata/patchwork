// flight3d's radar and receiver on the numbers of games/flight's hills: the ring site's radar over flat ground and a plane held still
// in its beam, flying straight away from it, what the radar sees of it by its size, and what the plane's receiver makes of the beam.
import { expect, test } from 'vitest'
import type { Row } from '#engine/engine.ts'
import scene from '#games/flight/hills.scene.json' with { type: 'json' }
import sky from '#games/flight/sky.scene.json' with { type: 'json' }
import { jam, run, seek, type Heard, type RadarState } from './flight3d.radar.ts'
import type { Flight, Vec3 } from './flight3d.sim.ts'

const DT = 1 / 60
const f = { ...scene.world.flight3d, planes: sky.world.flight3d.planes, mods: {} } as unknown as Flight
const SITE: Vec3 = [0, 1000, 0]
// dice of their own for each seed
const dice = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }
const thing = (kind: string, type: string, far: number, over = {}) => ({ id: 5, kind, data: { type, pos: [0, 1000, -far], rot: [0, 0, 0, 1], vel: [0, 0, -250], throttle: 1, broken: [], crashed: false, burst: '', rwr: { type: 'rwr', heard: [] as Heard[] }, ...over } }) as unknown as Row
// turned to show the site its nose, and its side
const NOSE = [0, 1, 0, 0], SIDE = [0, Math.SQRT1_2, 0, Math.SQRT1_2]
// The ring site's radar run over `row` for `sweeps` rounds of its rows, 3 s each.
const swept = (row: Row, sweeps = 1, seed = 1, on = true, others: Row[] = []) => {
  const radar: RadarState = { type: 'ring_battery', on, age: 0, hits: [] }, die = dice(seed * 7919)
  for (let i = 0; i < (sweeps * 3) / DT; i++) run(9, radar, { f, height: () => 0, things: [row, ...others], die }, DT, SITE, [0, 0, 0, 1])
  return { sees: radar.hits.some(h => h.id === row.id), heard: row.data.rwr.heard[0] as Heard | undefined }
}
const wide = (row: Row, sweeps: number) => {
  const off = Array.from({ length: 60 }, (_, i) => { row.data.rwr.heard = []; const { at } = swept(row, sweeps, i + 1).heard!; return Math.hypot(...at.map((v, k) => v - SITE[k])) })
  return { mean: off.reduce((a, b) => a + b) / off.length, least: Math.min(...off) }
}

test('a radar sees a big thing farther than a small one, and each hears it past where it is seen', () => {
  const at = (kind: string, type: string, far: number) => { const { sees, heard } = swept(thing(kind, type, far)); return [sees, !!heard] }
  expect(at('plane', 'fa18c', 7900)).toEqual([true, true])
  expect(at('plane', 'fa18c', 16100)).toEqual([false, false])
  expect(at('plane', 'b52', 24000)).toEqual([true, false])
  expect(at('plane', 'f22', 2000)).toEqual([false, true])
})

test('a receiver has only wrong guesses at where the radar is, one a pass, and believes a better place the more it has and the nearer it is', () => {
  const far = thing('plane', 'fa18c', 14000), near = thing('plane', 'fa18c', 2000)
  const once = wide(far, 1), often = wide(far, 8), close = wide(near, 1)
  expect(once.least).toBeGreaterThan(1)
  expect(often.mean).toBeLessThan(once.mean * 0.6)
  expect(often.mean).toBeGreaterThan(50)
  expect(close.mean).toBeLessThan(once.mean * 0.1)
  far.data.rwr.heard = []
  expect(swept(far, 4).heard!.guesses).toHaveLength(4)
})

test('a radar loses a plane that flies across its beam, and has it again when it turns away, and the plane hears it all the while', () => {
  const at = (vel: number[]) => { const { sees, heard } = swept(thing('plane', 'fa18c', 5000, { vel })); return [sees, !!heard] }
  expect(at([0, 0, -250])).toEqual([true, true])
  expect(at([250, 0, 0])).toEqual([false, true])
})

test('a radar sees a plane from farther off side on than from behind, and from nearer nose on', () => {
  const sees = (far: number, rot: number[]) => swept(thing('plane', 'fa18c', far, { rot })).sees
  const TAIL = [0, 0, 0, 1]
  expect([sees(9000, SIDE), sees(9000, TAIL)]).toEqual([true, false])
  expect([sees(7500, TAIL), sees(7500, NOSE)]).toEqual([true, false])
})

test('a radar sees a plane whose jammer is on, and one that flies beside it, only from nearer, and a receiver hears the jammer', () => {
  const jammer = { type: 'pod', on: true, age: 0 }
  const beside = (far: number) => ({ ...thing('plane', 'fa18c', far), id: 6 })
  expect(swept(thing('plane', 'fa18c', 5000, { jammer })).sees).toBe(false)
  expect(swept(thing('plane', 'fa18c', 5000, { jammer: { ...jammer, on: false } })).sees).toBe(true)
  expect(swept(thing('plane', 'fa18c', 3000, { jammer })).sees).toBe(true)
  expect(swept(beside(5000), 1, 1, true, [thing('plane', 'fa18c', 5600, { jammer })]).sees).toBe(false)
  const listener = thing('plane', 'fa18c', 30000)
  for (let i = 0; i < 3 / DT; i++) jam(9, jammer, { f, height: () => 0, things: [listener], die: dice(3) }, DT, SITE)
  expect(listener.data.rwr.heard.map((h: Heard) => [h.id, h.kind])).toEqual([[9, 'jammer']])
})

test('a radar switched off sees nothing and is not heard', () => {
  const { sees, heard } = swept(thing('plane', 'fa18c', 5000), 1, 1, false)
  expect([sees, heard]).toEqual([false, undefined])
})

test('a heat seeker sees a plane in afterburner from farther off than one throttled back, and its tail from farther than its nose, and is not heard', () => {
  const looked = (far: number, over: object) => {
    const row = thing('plane', 'fa18c', far, over), seeker: RadarState = { type: 'sidewinder', on: true, age: 0, hits: [] }
    for (let i = 0; i < 0.6 / DT; i++) seek(9, seeker, { f, height: () => 0, things: [row], die: dice(1) }, DT, SITE, [0, 0, 0, 1])
    expect(row.data.rwr.heard).toEqual([])
    return seeker.hits.length > 0
  }
  expect([looked(8000, { throttle: 1 }), looked(8000, { throttle: 0.5 })]).toEqual([true, false])
  expect([looked(3000, { throttle: 0.5 }), looked(3000, { throttle: 0.5, rot: NOSE })]).toEqual([true, false])
})
