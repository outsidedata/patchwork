// swimmer3d's swimming body. Each test writes its own scene: `world.swimmer3d`, whose `kinds` holds one kind
// `fish` (the numbers `K` says, with a test's own changes over it), and one row of that kind, whose `tick`
// sets its intents and then swims. The water is written in the test: a bed, a depth over it, and a surface,
// still at bed + depth or a surface of the test's own with a lean, and the body read back off the row after
// each step. `move`, walking a row on land and swimming it in deep water, is driven here through a scene
// that names a `wade` and a `walk` of the test's own, written to a folder the scenemanager loads; walker's
// own are proven in `plugins/walker/walker.swimmer3d.test.ts`, terrain3d's bed in
// `plugins/terrain3d/terrain3d.swimmer3d.test.ts` and ocean3d's surface in
// `plugins/ocean3d/ocean3d.swimmer3d.test.ts`.
import { afterAll, expect, test } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { boot, type Row, type Scene, type Truth, type W } from '#engine/engine.ts'
import { load } from '#addons/scenemanager/scenemanager.addon.ts'
import { scenemanager } from '#plugins/scenemanager/scenemanager.sim.ts'
import { check, columnOf, seek, submerged, swim, waterOf, type Numbers, type Water } from './swimmer3d.sim.ts'

const DT = 1 / 60
const K: Numbers = {
  radius: 0.4, accel: 3, turnRate: 6, turnMax: 4, rise: 1, sink: 1.5, buoyancy: 0.5, float: 0.2,
  clearance: 0.3, span: 1, bank: 0.1, bankMax: 0.3, pitch: 0.2, pitchMax: 0.5, lean: 8, seekSpeed: 2,
}
// A swimming row's prefab.
const FISH = { pos: [0, 0, 0], yaw: 0, vel: [0, 0, 0], grounded: true, speed: 0, pitch: 0, roll: 0, want: [0, 0, 0], face: null }
const wrap = (a: number) => a - 2 * Math.PI * Math.ceil((a - Math.PI) / (2 * Math.PI))

// Still water: a flat bed `under` metres down, the surface at 0, deeper than the bed nowhere.
const pool = (under: number): Water => ({
  bed: () => -under,
  depth: () => under,
  surface: () => ({ y: 0, normal: [0, 1, 0] }),
})

type Run = {
  at?: number[]; vel?: number[]; yaw?: number; want?: number[]; face?: number | null
  over?: Partial<Numbers>; steps?: number; kind?: string
  drive?: (me: Row, w: W, water: Water, i: number) => void
  each?: (me: Row, i: number) => boolean | void
}

const scene = (k: Numbers, o: Run): Scene => ({
  world: { swimmer3d: { kinds: { fish: k } } },
  prefabs: { [o.kind ?? 'fish']: FISH },
  actors: [{ is: o.kind ?? 'fish', pos: o.at ?? [0, -1, 0], vel: o.vel ?? [0, 0, 0], yaw: o.yaw ?? 0, want: o.want ?? [0, 0, 0], face: o.face ?? null }],
})

// Boots a scene in `water` and steps it. `each` sees the body after every step, and ends the run by
// returning true.
function run(water: Water, o: Run = {}) {
  const k = { ...K, ...o.over }
  let i = 0
  const truth = boot(scene(k, o), {
    [o.kind ?? 'fish']: { tick(me: Row, dt: number, w: W) { o.drive?.(me, w, water, i); swim(me, w, dt, water) } },
  })
  const me = truth.rows.find(r => r.kind === (o.kind ?? 'fish'))!
  for (; i < (o.steps ?? 120); i++) {
    truth.step(DT)
    if (o.each?.(me, i) === true) break
  }
  return { me, truth, k, steps: i }
}

const deep = pool(10)

test('vel eases toward want across by 1 − exp(−accel·dt) a step, and the body moves by it', () => {
  const e = 1 - Math.exp(-K.accel * DT)
  const seen: number[][] = []
  run(deep, { at: [0, -5, 0], want: [2, 0.4, -1], steps: 30, each: me => { seen.push(me.data.vel) } })
  seen.forEach((v, n) => {
    const part = 1 - (1 - e) ** (n + 1)
    expect(v[0]).toBeCloseTo(2 * part, 10)
    expect(v[1]).toBeCloseTo(0.4 * part, 10)
    expect(v[2]).toBeCloseTo(-1 * part, 10)
  })
  const { me } = run(deep, { at: [0, -5, 0], want: [2, 0.4, -1], steps: 30 })
  expect(me.data.pos[0]).toBeCloseTo(seen.reduce((s, v) => s + v[0] * DT, 0), 10)
  expect(me.data.pos[1]).toBeCloseTo(-5 + seen.reduce((s, v) => s + v[1] * DT, 0), 10)
  expect(me.data.speed).toBeCloseTo(Math.hypot(seen[29][0], seen[29][2]), 12)
  expect(me.data.grounded).toBe(true)
})

test('it rises no faster than rise and sinks no faster than sink', () => {
  let top = 0, least = 0
  run(deep, { at: [0, -9, 0], want: [0, 100, 0], steps: 240, each: me => { top = Math.max(top, me.data.vel[1]) } })
  expect(top).toBeLessThanOrEqual(K.rise)
  expect(top).toBeGreaterThan(K.rise * 0.99)
  run(deep, { at: [0, -0.2, 0], want: [0, -100, 0], steps: 240, each: me => { least = Math.min(least, me.data.vel[1]) } })
  expect(least).toBeGreaterThanOrEqual(-K.sink)
  expect(least).toBeLessThan(-K.sink * 0.99)
})

test('asking nothing up or down it floats up at buoyancy to its draught under the surface and rides there', () => {
  const ys: number[] = []
  const { me } = run(deep, { at: [0, -4, 0], want: [0.5, 0], steps: 900, each: m => { ys.push(m.data.pos[1]) } })
  for (let n = 1; n < ys.length; n++) expect(ys[n] - ys[n - 1]).toBeLessThanOrEqual(K.buoyancy * DT + 1e-12)
  expect(me.data.pos[1]).toBeCloseTo(-K.float, 12)
  expect(me.data.vel[1]).toBeCloseTo(0, 9)
  // A want of three with no up part asks nothing either.
  const three = run(deep, { at: [0, -4, 0], want: [0.5, 0, 0], steps: 900 })
  expect(three.me.data.pos).toEqual(me.data.pos)
  // Afloat, it stays on the surface until it asks down, and then leaves it at no more than sink.
  const dive: number[] = []
  run(deep, { at: [0, -4, 0], steps: 900, drive: (m, _w, _water, i) => { m.data.want = i < 700 ? [0, 0] : [0, -1, 0] }, each: (m, i) => { if (i >= 600) dive.push(m.data.pos[1]) } })
  expect(dive.slice(0, 100).every(y => y === -K.float)).toBe(true)
  expect(dive[dive.length - 1]).toBeLessThan(-K.float - 1)
  for (let n = 1; n < dive.length; n++) expect(dive[n - 1] - dive[n]).toBeLessThanOrEqual(K.sink * DT + 1e-12)
  // With no buoyancy it holds the depth it swims at.
  const held = run(deep, { at: [0, -4, 0], want: [0.5, 0], over: { buoyancy: 0 }, steps: 300 })
  expect(held.me.data.pos[1]).toBe(-4)
})

test('it is held over the bed at its clearance, lifted at rise, and never put under the bed', () => {
  // Asked down hard in water 3 m deep: it comes down to the clearance and rests there.
  const shallow = pool(3)
  const ys: number[] = []
  const { me } = run(shallow, { at: [0, -0.5, 0], want: [0, -5, 0], steps: 600, each: m => { ys.push(m.data.pos[1]) } })
  expect(Math.min(...ys)).toBeCloseTo(-3 + K.clearance, 12)
  expect(me.data.pos[1]).toBeCloseTo(-3 + K.clearance, 12)
  // On a bed rising under it faster than rise, it is lifted at rise, and kept on the bed where the rise
  // outruns it.
  const ramp: Water = { bed: x => -5 + 2 * x, depth: x => Math.max(0, 5 - 2 * x), surface: x => ({ y: Math.max(0, -5 + 2 * x), normal: [0, 1, 0] }) }
  let under = Infinity
  run(ramp, { at: [0, -5 + K.clearance, 0], vel: [2, 0, 0], want: [2, -1, 0], over: { rise: 0.5 }, steps: 60, each: m => { under = Math.min(under, m.data.pos[1] - ramp.bed(m.data.pos[0], 0)) } })
  expect(under).toBeGreaterThanOrEqual(-1e-12)
  // From under the clearance it is lifted at rise, never snapped.
  const lifted: number[] = []
  run(shallow, { at: [0, -3, 0], want: [0, -1, 0], steps: 30, each: m => { lifted.push(m.data.pos[1]) } })
  expect(lifted[0]).toBeCloseTo(-3 + K.rise * DT, 12)
})

test('over the surface it is lowered at sink to its draught, and where the water is shallower than its draught it lies on the bed', () => {
  const ys: number[] = []
  const { me } = run(deep, { at: [0, 2, 0], want: [0, 1, 0], steps: 300, each: m => { ys.push(m.data.pos[1]) } })
  expect(ys[0]).toBeCloseTo(2 - K.sink * DT, 12)
  expect(me.data.pos[1]).toBeCloseTo(-K.float, 12)
  const puddle = pool(0.1)
  const lying = run(puddle, { at: [0, -0.1, 0], want: [0, 1, 0], steps: 120 })
  expect(lying.me.data.pos[1]).toBe(-0.1)
  expect(columnOf(K, puddle, 0, 0)).toEqual({ lo: -0.1, hi: -0.1, top: -0.2, bed: -0.1, normal: [0, 1, 0] })
})

test('afloat it rides the surface as it moves, and leans with its swell', () => {
  // A surface rising 0.2 m a metre along x: the body facing +x floats nose up by its slope, the body
  // facing +z rolls left side up, its left being +x.
  const slope = 0.2
  const tilted: Water = {
    bed: () => -10, depth: x => 10 + slope * x,
    surface: x => { const l = Math.hypot(slope, 1); return { y: slope * x, normal: [-slope / l, 1 / l, 0] } },
  }
  const along = run(tilted, { at: [0, -K.float, 0], yaw: Math.PI / 2, face: Math.PI / 2, want: [0.5, 0], steps: 240 })
  expect(along.me.data.pos[1]).toBeCloseTo(slope * along.me.data.pos[0] - K.float, 9)
  expect(along.me.data.pitch).toBeCloseTo(Math.atan(slope) + K.pitch * along.me.data.vel[1], 4)
  const square = run(tilted, { at: [0, -K.float, 0], yaw: 0, face: 0, steps: 240 })
  expect(square.me.data.roll).toBeCloseTo(Math.atan(slope), 6)
  expect(Math.abs(square.me.data.pitch)).toBeLessThan(1e-6)
  // Under the surface, the swell does not lean it.
  const under = run(tilted, { at: [0, -5, 0], yaw: 0, face: 0, over: { buoyancy: 0 }, steps: 240 })
  expect(Math.abs(under.me.data.roll)).toBeLessThan(1e-9)
})

test('yaw eases toward face by turnRate, at most turnMax a second, the short way round, or toward where want goes across', () => {
  const yaws: number[] = []
  run(deep, { face: Math.PI / 2, over: { turnMax: 1 }, steps: 60, each: m => { yaws.push(m.data.yaw) } })
  yaws.slice(0, 20).forEach((y, n) => expect(y).toBeCloseTo((n + 1) * DT, 12))
  const { me } = run(deep, { yaw: 3, face: -3, steps: 1 })
  expect(me.data.yaw).toBeCloseTo(3 + (2 * Math.PI - 6) * (1 - Math.exp(-K.turnRate * DT)), 12)
  expect(run(deep, { want: [-1, 0, 1], steps: 240 }).me.data.yaw).toBeCloseTo(-Math.PI / 4, 6)
  expect(run(deep, { want: [-1, 1], steps: 240 }).me.data.yaw).toBeCloseTo(-Math.PI / 4, 6)
})

test('it banks into a turn, left side down for a turn of rising yaw, held by bankMax, and pitches with its rise', () => {
  // Turning at turnMax for good (a face always ahead of it): roll settles at −bank·turnMax, inside bankMax.
  const { me } = run(deep, { at: [0, -5, 0], want: [0, 0, 1], over: { buoyancy: 0, bank: 0.05 }, steps: 240, drive: m => { m.data.face = wrap(m.data.yaw + 2) } })
  expect(me.data.roll).toBeCloseTo(-0.05 * K.turnMax, 6)
  const held = run(deep, { at: [0, -5, 0], want: [0, 0, 1], over: { buoyancy: 0, bank: 1 }, steps: 240, drive: m => { m.data.face = wrap(m.data.yaw - 2) } })
  expect(held.me.data.roll).toBeCloseTo(K.bankMax, 6)
  const up = run(deep, { at: [0, -9, 0], want: [1, 0.5, 0], steps: 240 })
  expect(up.me.data.pitch).toBeCloseTo(K.pitch * up.me.data.vel[1], 4)
  const down = run(deep, { at: [0, -1, 0], want: [1, -5, 0], over: { pitch: 1 }, steps: 120 })
  expect(down.me.data.pitch).toBeCloseTo(-K.pitchMax, 6)
})

test('seek swims straight at a goal, closing on it every step, and stops within arrive', () => {
  const goal = [12, -4, -9]
  const gaps: number[] = []
  let there = -1
  const { me } = run(deep, {
    at: [0, -2, 0], steps: 1800,
    drive: (m, w, water) => { if (seek(m, w, goal, 0.2, water) && there < 0) there = gaps.length },
    each: m => { gaps.push(Math.hypot(...goal.map((g, i) => g - m.data.pos[i]))) },
  })
  expect(there).toBeGreaterThan(0)
  for (let n = 1; n < there; n++) expect(gaps[n]).toBeLessThanOrEqual(gaps[n - 1] + 1e-12)
  expect(me.data.face).toBe(null)
  expect(Math.hypot(...goal.map((g, i) => g - me.data.pos[i]))).toBeLessThanOrEqual(0.2 + K.buoyancy * DT)
  let fastest = 0
  run(deep, { at: [0, -2, 0], steps: 600, drive: (m, w, water) => { seek(m, w, goal, 0.2, water) }, each: m => { fastest = Math.max(fastest, Math.hypot(...m.data.vel)) } })
  expect(fastest).toBeLessThanOrEqual(K.seekSpeed + 1e-9)
  expect(fastest).toBeGreaterThan(K.seekSpeed * 0.95)
})

test('seek holds the goal\'s height in the water under it: over the surface at its draught, under the bed at its clearance', () => {
  let arrived = false
  const over = run(deep, { at: [0, -5, 0], steps: 1800, drive: (m, w, water) => { arrived = seek(m, w, [6, 50, 0], 0.1, water) }, each: () => arrived })
  expect(arrived).toBe(true)
  expect(Math.hypot(over.me.data.pos[0] - 6, over.me.data.pos[1] + K.float, over.me.data.pos[2])).toBeLessThanOrEqual(0.1)
  arrived = false
  const shallow = pool(3)
  const under = run(shallow, { at: [0, -1, 0], steps: 1800, drive: (m, w, water) => { arrived = seek(m, w, [6, -50, 0], 0.1, water) }, each: () => arrived })
  expect(arrived).toBe(true)
  expect(Math.hypot(under.me.data.pos[0] - 6, under.me.data.pos[1] - (-3 + K.clearance), under.me.data.pos[2])).toBeLessThanOrEqual(0.1)
})

test('submerged: a body is wholly under the surface once its top, pos + tall, is under it', () => {
  const seen: boolean[] = []
  run(deep, { at: [0, -0.5, 0], steps: 1, over: { buoyancy: 0 }, drive: (m, w, water) => { seen.push(submerged(m, w, water, 0.4), submerged(m, w, water, 0.6)) } })
  expect(seen).toEqual([true, false])
})

test('a row swims as the kind its `as` names', () => {
  const truth = boot({
    world: { swimmer3d: { kinds: { fish: K } } },
    prefabs: { player: { ...FISH, as: 'fish' } },
    actors: [{ is: 'player', pos: [0, -5, 0], want: [1, 0.5, 0] }],
  }, { player: { tick(me: Row, dt: number, w: W) { swim(me, w, dt, deep) } } })
  for (let i = 0; i < 120; i++) truth.step(DT)
  const fish = run(deep, { at: [0, -5, 0], want: [1, 0.5, 0], steps: 120 })
  expect(truth.rows.find(r => r.kind === 'player')!.data.pos).toEqual(fish.me.data.pos)
})

test('a number out of range throws naming the kind and the field', () => {
  expect(() => check({ fish: { ...K, rise: 0 } })).toThrow('swimmer3d kind fish: rise 0 is not a number above 0')
  expect(() => check({ fish: { ...K, float: -1 } })).toThrow('swimmer3d kind fish: float -1 is not a number at or above 0')
  expect(() => check({ fish: { ...K, span: NaN } })).toThrow('swimmer3d kind fish: span NaN is not a number above 0')
  expect(() => check({ fish: { ...K, buoyancy: 2 } })).toThrow('swimmer3d kind fish: buoyancy 2 is above rise 1')
  expect(() => run(deep, { over: { lean: 0 }, steps: 1 })).toThrow('swimmer3d kind fish: lean 0 is not a number above 0')
})

test('a kind the table lacks throws naming it', () => {
  expect(() => run(deep, { kind: 'eel', steps: 1 })).toThrow('swimmer3d kinds has no kind eel')
})

test('a scene that names no bed throws when asked for its water', () => {
  let seen: W | undefined
  const truth = boot({ world: { swimmer3d: { kinds: { fish: K } } }, prefabs: { probe: {} }, actors: [{ is: 'probe' }] }, { probe: { tick(_me: Row, _dt: number, w: W) { seen = w } } })
  truth.step(DT)
  expect(() => waterOf(seen!)).toThrow('swimmer3d is asked for the water its mods make, and the scene names no world.swimmer3d.mods.bed')
})

test('two runs of the same intents land on the same numbers', () => {
  const wavy: Water = {
    bed: (x, z) => -6 + Math.sin(x / 5) * Math.cos(z / 4), depth: (x, z) => 6 - Math.sin(x / 5) * Math.cos(z / 4),
    surface: (x, z) => ({ y: 0.1 * Math.sin(x + z), normal: [0, 1, 0] }),
  }
  const once = () => {
    const out: unknown[] = []
    run(wavy, { at: [0, -3, 0], steps: 600, drive: (m, w, water, i) => { if (i < 400) seek(m, w, [20, -2, -10], 0.3, water); else m.data.want = [1, 0] }, each: m => { out.push(structuredClone(m.data)) } })
    return out
  }
  expect(once()).toEqual(once())
})

// ---------------------------------------------------------------- move, through a scene's mods

// A manager and a child the scenemanager loads, whose mods are files of the test's own: a `land` plugin
// whose `bed` is a shore sloping down along −x into a sea 4 m deep (the waterline at x = 0, the bed 0.25 m
// down a metre), and whose `wade` and `walk` stand for walker's: a wade of 0.5 m for the `gator` and none for
// the `fish`, and a walk that steps the row by its `want` across, on the bed (or the dry land) under it.
const dir = mkdtempSync(join(tmpdir(), 'swimmer3d-'))
afterAll(() => rmSync(dir, { recursive: true }))
const path = (p: string) => JSON.stringify(new URL(p, import.meta.url).pathname)
const land = `
export const bed = (w, x, z) => Math.max(-4, 0.25 * x)
export const depth = (w, x, z) => Math.max(0, -Math.max(-4, 0.25 * x))
export const wade = (w, me) => (me.kind === 'gator' ? 0.5 : undefined)
export const walk = (w, me, dt) => {
  const [x, , z] = me.data.pos
  const nx = x + me.data.want[0] * dt, nz = z + me.data.want[1] * dt
  me.data.walked = (me.data.walked ?? 0) + 1
  me.data.pos = [nx, bed(w, nx, nz), nz]
  me.data.vel = [me.data.want[0], 0, me.data.want[1]]
}
`
const names = ['bed', 'depth', 'wade', 'walk']
writeFileSync(join(dir, 'home.scene.json'), JSON.stringify({
  world: {
    shipped: { plugins: ['land'] },
    swimmer3d: { kinds: { gator: K, fish: K }, mods: Object.fromEntries(names.map(n => [n, 'land'])) },
  },
  prefabs: { engine: { dt: DT }, scenemanager: { out: {} }, gator: { ...FISH, swimming: false, want: [0, 0] }, fish: FISH, probe: {} },
  actors: [{ is: 'scenemanager' }, { is: 'gator', pos: [8, 2, 0] }, { is: 'fish', pos: [8, 2, 0] }, { is: 'probe' }],
  plugins: ['scenemanager'],
}))
writeFileSync(join(dir, 'home.sim.ts'), `
import { scenemanager } from ${path('../scenemanager/scenemanager.sim.ts')}
import { move, waterOf } from ${path('./swimmer3d.sim.ts')}
import file from './home.scene.json' with { type: 'json' }
const mover = { tick(me, dt, w) { move(me, w, dt, waterOf(w)) } }
export const sim = {
  scenemanager, gator: mover, fish: mover,
  probe: { before(_me, _dt, w) { globalThis.swimmer3dHome = w } },
}
export const scene = file
`)
mkdirSync(join(dir, 'plugins', 'land'), { recursive: true })
writeFileSync(join(dir, 'plugins', 'land', 'land.swimmer3d.ts'), land)
writeFileSync(join(dir, 'plugins', 'land', 'land.plugin.ts'), 'export function land() { return {} }\n')

async function home() {
  const top: Scene = {
    prefabs: { engine: { dt: DT }, scenemanager: { scenes: { home: { file: 'home.scene.json', suspend: false } }, dt: DT, entry: 'home', port: 0 } },
    actors: [{ is: 'scenemanager' }],
    plugins: ['scenemanager'],
    seats: 1,
  }
  const child = (await load(boot(top, { scenemanager }), pathToFileURL(dir + '/').href)).get('home')! as Truth
  child.step(DT)
  return { child, w: (globalThis as { swimmer3dHome?: W }).swimmer3dHome!, row: (kind: string) => child.rows.find(r => r.kind === kind)! }
}

test('move walks a row with a wade on land and in water no deeper than it, swims it past it, and walks it out again', async () => {
  const { child, w, row } = await home()
  const water = waterOf(w)
  const gator = row('gator')
  // Into the sea along −x at 1 m/s: walked down the shore until the water ahead is deeper than its wade.
  gator.data.want = [-1, 0]
  let walkedDeepest = 0, entered = NaN
  for (let i = 0; i < 20 / DT; i++) {
    const was = gator.data.swimming
    child.step(DT)
    const [x] = gator.data.pos
    if (!gator.data.swimming) walkedDeepest = Math.max(walkedDeepest, water.depth(x, 0))
    else if (!was) entered = x
  }
  expect(walkedDeepest).toBeLessThanOrEqual(0.5)
  // It took to the water a radius short of where the water is its wade deep, x = −2.
  expect(entered).toBeCloseTo(-2 + K.radius, 1)
  expect(gator.data.swimming).toBe(true)
  expect(gator.data.grounded).toBe(true)
  // Far out, it floats at its draught under the still surface at 0.
  expect(gator.data.pos[1]).toBeCloseTo(-K.float, 6)
  const walked = gator.data.walked
  // Back along +x, swimming wants of three: swum until the water under it and ahead is its wade, then walked.
  gator.data.want = [1, 0, 0]
  let left = NaN
  for (let i = 0; i < 30 / DT; i++) {
    const was = gator.data.swimming
    child.step(DT)
    if (was && !gator.data.swimming) left = gator.data.pos[0]
  }
  expect(left).toBeCloseTo(-2, 1)
  expect(left).toBeGreaterThanOrEqual(-2 - 1e-9)
  expect(gator.data.swimming).toBe(false)
  // Walking again its `want` is walker's [x, z], and its walk was stepped.
  expect(gator.data.want).toEqual([1, 0])
  expect(gator.data.walked).toBeGreaterThan(walked)
  expect(gator.data.pos[1]).toBe(water.bed(gator.data.pos[0], 0))
})

test('move swims a row with no wade everywhere, and a scene naming one of wade and walk without the other throws', async () => {
  const { child, row } = await home()
  const fish = row('fish')
  fish.data.want = [-1, 0, 0]
  for (let i = 0; i < 5 / DT; i++) child.step(DT)
  expect(fish.data.walked).toBeUndefined()
  expect(fish.data.swimming).toBeUndefined()
  const mods = child.world.swimmer3d.mods
  const walk = mods.walk
  delete mods.walk
  try {
    expect(() => child.step(DT)).toThrow('swimmer3d names world.swimmer3d.mods.wade and no world.swimmer3d.mods.walk')
  } finally {
    mods.walk = walk
  }
})
