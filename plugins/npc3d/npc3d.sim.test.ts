// npc3d's crowd3d body on ground whose up is not [0, 1, 0]: walking writes the up where it stands and the
// order's, its way across the ground under it and its facing in that ground's frame; standing writes the
// up where it stood; and a row that carries no up and is handed none is written as ever. And its flyer body's
// orders: flying writes a goal in the air, halting takes it back, and facing sets the yaw it turns to (the body's
// flying and perching are tested on the wateringhole's toucan, `games/wateringhole/plugins/animals`).
// And a body a plugin delivers (`world.npc3d.mods.bodies`): a game folder written for the test ships a
// plugin, `drift`, whose `drift.npc3d.ts` delivers a `drift` body and a `walker` of its own; a moth of the
// drift body wanders on it by npc3d's own `wander`, the delivered walker takes the place of npc3d's, the
// other three of npc3d's own stay, and a body no one has throws.
import { afterAll, expect, test } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'
import { boot, type Row, type Scene, type W } from '#engine/engine.ts'
import { load } from '#addons/scenemanager/scenemanager.addon.ts'
import { scenemanager } from '#plugins/scenemanager/scenemanager.sim.ts'
import { frame, standing, where } from '#plugins/crowd3d/crowd3d.sim.ts'
import { bodies, bodiesOf, bodyOf } from './npc3d.sim.ts'

const body = bodies.crowd3d
const w = undefined as unknown as W
const person = (data: Record<string, unknown>) =>
  ({ id: 1, kind: 'person', data: { pos: [0, 0, 0], to: [0, 0, 0], yaw: 0, speed: 0, since: 0, through: null, clip: 'idle', body: 'b', holding: {}, ...data } }) as unknown as Row
const near = (a: number[], b: number[]) => b.forEach((v, i) => expect(a[i]).toBeCloseTo(v, 9))
// The way a yaw faces in the world on the ground whose up is `n`.
const ahead = (n: number[], yaw: number) => frame(n).map(r => r[0] * Math.sin(yaw) + r[2] * Math.cos(yaw))
const S = Math.SQRT1_2

test('walking from the floor onto the edge writes both ups, ends when the way across the ground under it is walked, and faces along it', () => {
  const me = person({ pos: [1, 0, 0], to: [1, 0, 0], normal: [0, 1, 0], normalTo: [0, 1, 0] })
  const ends = body.go(me, w, 2, [0, 0, 0], 1.5, 'walk', undefined, [S, S, 0])
  expect(me.data.normal).toEqual([0, 1, 0])
  expect(me.data.normalTo).toEqual([S, S, 0])
  expect(me.data.speed).toBe(1.5)
  expect(ends).toBeCloseTo(2 + Math.cos(Math.PI / 8) / 1.5, 9)
  // Halfway, it faces the way it walks, laid onto the ground under it.
  const half = standing(me, 2 + Math.cos(Math.PI / 8) / 3)
  near(ahead(half.normal, half.yaw), [-Math.cos(Math.PI / 8), Math.sin(Math.PI / 8), 0])
  // Stood there at the end, on the edge's up, facing on over the edge.
  body.stand(me, w, 10, 'idle')
  expect(me.data.speed).toBe(0)
  near(me.data.pos, [0, 0, 0])
  near(me.data.normal, [S, S, 0])
  expect(me.data.normalTo).toEqual(me.data.normal)
  near(ahead(me.data.normal, me.data.yaw), [-S, S, 0])
})

test('up the wall onto its up: the walk is the wall\'s 3 metres, not nothing across the floor', () => {
  const me = person({ pos: [0, 0, 0], to: [0, 0, 0], normal: [1, 0, 0], normalTo: [1, 0, 0] })
  const ends = body.go(me, w, 0, [0, 3, 0], 1.5, 'walk', undefined, [1, 0, 0])
  expect(ends).toBeCloseTo(2, 9)
  near(where(me, 1), [0, 1.5, 0])
  near(ahead([1, 0, 0], me.data.yaw), [0, 1, 0])
  // Halted halfway: there, on the wall's up, still facing up it.
  body.halt(me, 1)
  near(me.data.pos, [0, 1.5, 0])
  expect(me.data.normal).toEqual([1, 0, 0])
  near(ahead([1, 0, 0], me.data.yaw), [0, 1, 0])
})

test('the flyer body: an order to fly writes a goal in the air, a halt takes it back with its want, and facing sets the yaw to turn to', () => {
  const flyer = bodies.flyer
  const bird = () => ({ id: 2, kind: 'bird', data: { pos: [1, 5, 2], yaw: 0.3, goal: null, want: [0, 0, 0], face: 1, arrived: false } }) as unknown as Row
  // it is stepped, not a course, and it takes no route: a route is the ground's
  expect(flyer.continuous).toBe(false)
  expect(flyer.routes).toBe(false)
  const me = bird()
  expect(flyer.where(me, 0)).toEqual([1, 5, 2])
  expect(flyer.facing(me, 0)).toBe(0.3)
  expect(flyer.moving(me)).toBe(false)
  // the whole goal, its height too, as a new array; and the turn it was asked to make is dropped
  const to = [10, 30, -4]
  expect(flyer.go(me, w, 0, to, 7, 'fly')).toBe(0)
  expect(me.data.goal).toEqual([10, 30, -4])
  expect(me.data.goal).not.toBe(to)
  expect(me.data.face).toBe(null)
  expect(flyer.moving(me)).toBe(true)
  flyer.face(me, 0, 2)
  expect(me.data.face).toBe(2)
  flyer.halt(me, 0)
  expect(me.data.goal).toBe(null)
  expect(me.data.want).toEqual([0, 0, 0])
  expect(flyer.moving(me)).toBe(false)
})

test('a row that carries no up and is handed none is written as ever: no up, its yaw across the floor', () => {
  const me = person({ pos: [0, 0, 0], to: [0, 0, 0] })
  const ends = body.go(me, w, 0, [3, 1, 4], 1, 'walk')
  expect(ends).toBe(5)
  expect('normal' in me.data).toBe(false)
  expect('normalTo' in me.data).toBe(false)
  expect(me.data.yaw).toBe(Math.atan2(3, 4))
  body.stand(me, w, 1, 'idle')
  expect('normal' in me.data).toBe(false)
  expect(me.data.yaw).toBe(Math.atan2(3, 4))
})

// The drift body: it flies straight to where it is sent at the speed it is sent at, and stands where it is.
const DRIFT = `
const at = (me, time) => {
  const d = me.data, far = Math.hypot(d.to[0] - d.from[0], d.to[1] - d.from[1], d.to[2] - d.from[2])
  const s = far === 0 ? 1 : Math.min(1, ((time - d.since) * d.speed) / far)
  return d.from.map((v, i) => v + (d.to[i] - v) * s)
}
const drift = {
  continuous: true,
  routes: false,
  where: at,
  facing: () => 0,
  stand(me, _w, time) { const p = at(me, time); me.data.from = p; me.data.to = p; me.data.since = time; me.data.speed = 0 },
  go(me, _w, time, to, speed) {
    const p = at(me, time)
    me.data.from = p; me.data.to = [...to]; me.data.since = time; me.data.speed = speed; me.data.went++
    return time + Math.hypot(to[0] - p[0], to[1] - p[1], to[2] - p[2]) / speed
  },
  moving: me => me.data.speed > 0,
  halt(me, time) { drift.stand(me, undefined, time) },
  face() {},
  hands() {},
  hold() {},
  tick(me, _w, _dt, time) { me.data.pos = at(me, time) },
}
export const bodies = () => ({ drift, walker: { ...drift, delivered: 'drift' } })
`
const DT = 1 / 60
const dirs: string[] = []
afterAll(() => { for (const d of dirs) rmSync(d, { recursive: true }) })

async function meadow() {
  const dir = mkdtempSync(join(tmpdir(), 'npc3d-bodies-'))
  dirs.push(dir)
  const sight = { eye: 0, at: 0, cone: 90, range: 1, edge: { cone: 0, range: 0, weight: 0 }, kinds: [] }
  const defs = {
    moth: {
      body: 'drift', sight, look: { rate: 1, reach: 0 }, notice: { time: 1, fall: 1 }, memory: 1,
      think: 0.5, stay: 0, whim: 0, react: [0, 0],
      behaviors: { wander: { weight: 1, reach: 2, bounds: [3, 3], speed: 1, clip: 'fly' } },
    },
    ghost: { body: 'none', sight },
  }
  writeFileSync(join(dir, 'defs.json'), JSON.stringify(defs))
  const field = {
    world: {
      seed: 7,
      defs: 'defs',
      loader: { assets: { defs: { type: 'json', url: relative(process.cwd(), join(dir, 'defs.json')), preload: true } } },
      shipped: { plugins: ['drift'] },
      npc3d: { mods: { bodies: ['drift'] } },
    },
    prefabs: {
      engine: { dt: DT, width: 320, height: 200 }, scenemanager: { out: {} }, loader: {},
      npc3d: { time: 0, sounds: [], next: 1 },
      moth: {
        pos: [0, 1, 0], from: [0, 1, 0], to: [0, 1, 0], since: 0, speed: 0, went: 0,
        look: 0, gaze: null, seen: [], noticing: {}, facts: [], doing: '', until: 0, wake: 0, arrived: false, told: null, route: null,
      },
    },
    actors: [{ is: 'scenemanager' }, { is: 'loader' }, { is: 'npc3d' }, { is: 'moth' }],
    plugins: ['scenemanager'],
  }
  writeFileSync(join(dir, 'field.scene.json'), JSON.stringify(field))
  const path = (p: string) => JSON.stringify(new URL(p, import.meta.url).pathname)
  writeFileSync(join(dir, 'field.sim.ts'), `
import { scenemanager } from ${path('../scenemanager/scenemanager.sim.ts')}
import { loader } from ${path('../loader/loader.sim.ts')}
import { npc3d, npc } from ${path('./npc3d.sim.ts')}
import file from './field.scene.json' with { type: 'json' }
export const sim = { scenemanager, loader, npc3d, moth: npc }
export const scene = file
`)
  mkdirSync(join(dir, 'plugins', 'drift'), { recursive: true })
  writeFileSync(join(dir, 'plugins', 'drift', 'drift.npc3d.ts'), DRIFT)
  const top: Scene = {
    prefabs: { engine: { dt: DT }, scenemanager: { scenes: { field: { file: 'field.scene.json', suspend: false } }, dt: DT, entry: 'field', port: 0 } },
    actors: [{ is: 'scenemanager' }],
    plugins: ['scenemanager'],
    seats: 1,
  }
  const truth = boot(top, { scenemanager })
  const child = (await load(truth, pathToFileURL(dir + '/').href)).get('field')! as any
  return { truth, child, moth: () => child.rows.find((r: Row) => r.kind === 'moth') as Row }
}

test('a moth of a body a plugin delivers wanders on it by npc3d\'s own wander, within its bounds', async () => {
  const { truth, child, moth } = await meadow()
  const seen: number[][] = []
  for (let i = 0; i < 10 * 60; i++) {
    truth.step(DT)
    seen.push([...moth().data.pos])
  }
  expect(moth().data.doing).toBe('wander')
  // it was sent somewhere several times, and went: its place is the drift body's, along its line
  expect(moth().data.went).toBeGreaterThan(2)
  const far = Math.max(...seen.map(p => Math.hypot(p[0], p[2])))
  expect(far).toBeGreaterThan(0.2)
  for (const p of seen) {
    expect(Math.abs(p[0])).toBeLessThanOrEqual(3 + 1e-9)
    expect(Math.abs(p[2])).toBeLessThanOrEqual(3 + 1e-9)
    expect(p[1]).toBeCloseTo(1, 9)
  }
  expect(bodyOf(child.world, 'moth', { body: 'drift' })).toBe(bodiesOf(child.world).drift)
})

test('a delivered body of npc3d\'s own name takes the place of npc3d\'s; its other bodies stay; a body no one has throws', async () => {
  const { child } = await meadow()
  const all = bodiesOf(child.world) as Record<string, any>
  expect(all.walker.delivered).toBe('drift')
  expect(all.walker).not.toBe(bodies.walker)
  expect(all.flyer).toBe(bodies.flyer)
  expect(all.swimmer).toBe(bodies.swimmer)
  expect(all.crowd3d).toBe(bodies.crowd3d)
  expect(() => bodyOf(child.world, 'ghost', { body: 'none' })).toThrow('npc3d has no body none, which ghost\'s definition names: none of its own, and no plugin world.npc3d.mods.bodies names delivers it')
})

// A door on a route (Routes): a game folder ships a plugin, `hall`, whose `hall.npc3d.ts` delivers a `strider` (the
// drift body taking routes), a `route` through a door `d` (its places at x 1 and x 2) and a `door` mod that has the
// NPC wait 1.5 s the first time it is asked and 0 after. The moth walks to the door's first place, stands there held,
// asked at the moment that leg ended, and goes through once the wait is over.
const HALL = `${DRIFT.replace(/export const bodies.*\n/, '')}
const strider = { ...drift, routes: undefined }
export const bodies = () => ({ strider })
export const route = (_w, _from, to) => [{ at: [1, 1, 0], door: 'd' }, { at: [2, 1, 0], door: 'd' }, to]
export const door = (_w, _me, name, time) => { (globalThis.hallAsks ??= []).push([name, time]); return globalThis.hallAsks.length === 1 ? 1.5 : 0 }
`

test('a moth at a door on its route stands held at its first place for the wait the door mod gives, then goes through', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'npc3d-door-'))
  dirs.push(dir)
  const sight = { eye: 0, at: 0, cone: 90, range: 1, edge: { cone: 0, range: 0, weight: 0 }, kinds: [] }
  const defs = {
    moth: {
      body: 'strider', sight, look: { rate: 1, reach: 0 }, notice: { time: 1, fall: 1 }, memory: 1, wait: 'idle',
      think: 0.5, stay: 0, whim: 0, react: [0, 0],
      behaviors: { wander: { weight: 1, reach: 2, bounds: [9, 9], speed: 1, clip: 'fly' } },
    },
  }
  writeFileSync(join(dir, 'defs.json'), JSON.stringify(defs))
  const field = {
    world: {
      seed: 7,
      defs: 'defs',
      loader: { assets: { defs: { type: 'json', url: relative(process.cwd(), join(dir, 'defs.json')), preload: true } } },
      shipped: { plugins: ['hall'] },
      npc3d: { mods: { bodies: ['hall'], route: 'hall', door: 'hall' } },
    },
    prefabs: {
      engine: { dt: DT, width: 320, height: 200 }, scenemanager: { out: {} }, loader: {},
      npc3d: { time: 0, sounds: [], next: 1 },
      moth: {
        pos: [0, 1, 0], from: [0, 1, 0], to: [0, 1, 0], since: 0, speed: 0, went: 0,
        look: 0, gaze: null, seen: [], noticing: {}, facts: [], doing: '', until: 0, wake: 0, arrived: false, told: null, route: null,
      },
    },
    actors: [{ is: 'scenemanager' }, { is: 'loader' }, { is: 'npc3d' }, { is: 'moth' }],
    plugins: ['scenemanager'],
  }
  writeFileSync(join(dir, 'field.scene.json'), JSON.stringify(field))
  const path = (p: string) => JSON.stringify(new URL(p, import.meta.url).pathname)
  writeFileSync(join(dir, 'field.sim.ts'), `
import { scenemanager } from ${path('../scenemanager/scenemanager.sim.ts')}
import { loader } from ${path('../loader/loader.sim.ts')}
import { npc3d, npc } from ${path('./npc3d.sim.ts')}
import file from './field.scene.json' with { type: 'json' }
export const sim = { scenemanager, loader, npc3d, moth: npc }
export const scene = file
`)
  mkdirSync(join(dir, 'plugins', 'hall'), { recursive: true })
  writeFileSync(join(dir, 'plugins', 'hall', 'hall.npc3d.ts'), HALL)
  const top: Scene = {
    prefabs: { engine: { dt: DT }, scenemanager: { scenes: { field: { file: 'field.scene.json', suspend: false } }, dt: DT, entry: 'field', port: 0 } },
    actors: [{ is: 'scenemanager' }],
    plugins: ['scenemanager'],
    seats: 1,
  }
  const truth = boot(top, { scenemanager })
  const child = (await load(truth, pathToFileURL(dir + '/').href)).get('field')! as any
  const moth = () => child.rows.find((r: Row) => r.kind === 'moth') as Row
  const asks = () => (globalThis as { hallAsks?: [string, number][] }).hallAsks ?? []
  const steps = (s: number) => { for (let i = 0; i < Math.round(s * 60); i++) truth.step(DT) }
  for (let i = 0; i < 600 && moth().data.doing !== 'wander'; i++) truth.step(DT)
  expect(moth().data.doing).toBe('wander')
  const set = moth().data.since as number
  // one metre to the door's first place, at speed 1
  steps(1.2)
  expect(asks()).toEqual([['d', set + 1]])
  expect(moth().data.route.held).toBe(true)
  expect(moth().data.pos[0]).toBeCloseTo(1, 6)
  steps(1.2)
  expect(moth().data.pos[0]).toBeCloseTo(1, 6)
  // the wait over, asked again, it goes through
  steps(0.5)
  expect(asks().length).toBe(2)
  expect(asks()[1][1]).toBeCloseTo(set + 2.5, 6)
  expect(moth().data.route.held).toBe(false)
  expect(moth().data.pos[0]).toBeGreaterThan(1)
})
