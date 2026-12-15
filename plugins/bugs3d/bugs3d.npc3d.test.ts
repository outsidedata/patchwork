// bugs3d's swarm body for npc3d: a swarm row whose species flies `led` goes where `go` sends it and nowhere of its own,
// says it has got there, lands when it is stood, takes off when it is sent again, and circles where it is when halted.
import { expect, test } from 'vitest'
import { boot, type Row, type Scene, type Sim } from '#engine/engine.ts'
import { prepare } from '#addons/scenemanager/scenemanager.addon.ts'
import { jsonAt, written } from '#plugins/loader/loader.sim.ts'
import { bodies } from './bugs3d.npc3d.ts'

const DT = 1 / 60
const flock = { speed: 0.9, turn: 7, see: 0.12, apart: 0.035, keep: 1.6, with: 0.5, toward: 0.35, home: 2, height: [0.15, 1.4], clear: 0.006, pull: 0.9, settle: 1.2 }
const sheet = {
  bugs: {},
  swarms: {
    bee: {
      flight: { speed: 0.5, turn: 4, near: 0.1, range: 3, height: [0.3, 1.2], every: [1000, 1000], bob: 0, bobs: 1, hover: [0, 0], toward: { led: {} } },
      perch: { speed: 0.4, turn: 8, reach: 0.02, flat: 0.7, tries: 8, stay: [1000, 1000], again: { any: {} } },
      scare: { reach: 0.5 },
      move: { flock },
      items: {},
    },
  },
}
const url = '/bugs3d-test/bugs.json'
written(url, JSON.stringify(sheet))
await jsonAt('bugs', url)

const body = bodies().swarm
let time = 0
const swarm: Sim[string] = { tick(me, dt, w) { time += dt; body.tick!(me, w, dt, time, {}) } }

test('a led swarm goes where it is sent and says so; stood, it lands on a crate; sent again, it takes off', async () => {
  const scene: Scene = {
    world: {
      seed: 3,
      loader: { assets: { bugs: { type: 'json', url, preload: true } } },
      bugs3d: { sheet: 'bugs', kinds: [], swarms: ['swarm'], scare: [], mods: { perches: ['shapes3d'], behaviors: ['shapes3d'] } },
      shapes3d: { kinds: { crate: { shape: { box: { size: [0.6, 0.5, 0.6] } } } } },
    },
    prefabs: {
      swarm: { home: [0, 0, 0], pos: [0, 0.6, 0], head: [0, 0, 1], up: [0, 1, 0], state: 'fly', aim: null, spot: null, tired: null, rest: 0, t: 0, phase: null, on: null, swarm: 'bee', range: 2, count: 100, seed: 1, hold: null, goal: null, until: 0, arrived: false },
    },
    actors: [{ is: 'swarm' }, { is: 'crate', pos: [1, 0, -0.5], yaw: 0 }],
  } as unknown as Scene
  scene.prefabs!.crate = { pos: [0, 0, 0], yaw: 0 }
  await prepare({}, [], scene.world!)
  const truth = boot(scene, { swarm, crate: {} })
  const me = (): Row => truth.rows.find(r => r.kind === 'swarm')!

  // before it is sent anywhere it circles where it is, flying at its speed and turning as hard as it may: a ring
  // speed / turn metres round, 0.125
  for (let i = 0; i < 120; i++) truth.step(DT)
  expect(Math.hypot(me().data.pos[0], me().data.pos[2])).toBeLessThanOrEqual(2 * 0.125 + 1e-9)

  // sent, it flies there, and says it has got there
  expect(body.go(me(), {} as any, time, [1.2, 0.8, -0.6], 0, '')).toBe(0)
  expect(body.moving(me())).toBe(true)
  let steps = 0
  while (body.moving(me()) && steps < 600) { truth.step(DT); steps++ }
  expect(body.moving(me())).toBe(false)
  expect(me().data.arrived).toBe(true)
  const p = me().data.pos
  expect(Math.hypot(p[0] - 1.2, p[1] - 0.8, p[2] + 0.6)).toBeLessThanOrEqual(0.1)

  // stood, it lands on the crate, the one thing there is, and rests there
  body.stand(me(), {} as any, time, '')
  let perched = false
  for (let i = 0; i < 600 && !perched; i++) { truth.step(DT); perched = me().data.state === 'perch' }
  expect(perched).toBe(true)
  expect(Object.keys(me().data.on)).toEqual(['box'])
  expect(me().data.pos[1]).toBeCloseTo(0.5, 9)

  // sent again, it takes off at once for where it is sent
  body.go(me(), {} as any, time, [-1, 0.7, 0.4], 0, '')
  truth.step(DT)
  expect(me().data.state).toBe('fly')
  expect(me().data.on).toBeNull()
  expect(me().data.aim).toEqual([-1, 0.7, 0.4])

  // halted, it circles where it is
  body.halt(me(), time)
  const at = [...me().data.pos]
  for (let i = 0; i < 120; i++) truth.step(DT)
  expect(Math.hypot(me().data.pos[0] - at[0], me().data.pos[2] - at[2])).toBeLessThanOrEqual(2 * 0.125 + 1e-9)
})
