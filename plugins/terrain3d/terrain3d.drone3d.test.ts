// terrain3d's mod for drone3d, on a scene booted as a game's is: drones flown at steep hills in every
// direction for ten seconds, and never one of them under the land.
import { afterAll, expect, test } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { boot, type Scene } from '#engine/engine.ts'
import { load } from '#addons/scenemanager/scenemanager.addon.ts'
import { scenemanager } from '#plugins/scenemanager/scenemanager.sim.ts'
import { written } from '#plugins/loader/loader.sim.ts'
import { landOf, type Field } from './terrain3d.sim.ts'

const DT = 1 / 60
const RADIUS = 0.15
const field = {
  program: { world: 600, hscale: 60, sea: 0.5, flood: false, out: 'hills', nodes: [{ id: 'hills', op: 'noise', kind: 'simplex', freq: 12, seed: 3 }] },
  analysis: { slopeStep: 1.5, curveStep: 4, positionRadius: 18, occlusionRadius: 30, occlusionSteps: 5, cliffProbe: 12, cliffSlope: 0.5, cliffDrop: 7, flatAngle: 0.03, records: 50000 },
  ground: { layers: [{ name: 'grass', map: 'grass', scale: 30 }] },
  surfaces: {},
  layers: [],
} as unknown as Field
written('/terrain3d-drone3d-test/hills.json', JSON.stringify(field))

const dir = mkdtempSync(join(tmpdir(), 'terrain3d-drone3d-'))
afterAll(() => rmSync(dir, { recursive: true }))
const path = (p: string) => JSON.stringify(new URL(p, import.meta.url).pathname)
const rate = { center: 180, max: 700, expo: 0.5 }
// Each tipped 70° over its own way, with too little thrust to hold it up there.
const actors = Array.from({ length: 12 }, (_, n) => {
  const yaw = (n * Math.PI) / 6, tip = (-70 * Math.PI) / 360
  const [sy, cy, sx, cx] = [Math.sin(yaw / 2), Math.cos(yaw / 2), Math.sin(tip), Math.cos(tip)]
  return { is: 'drone', pos: [n * 7, 50, n * 5], rot: [cy * sx, sy * cx, -sy * sx, cy * cx], throttle: n % 2 ? 0.3 : 0.2 }
})
writeFileSync(join(dir, 'hills.scene.json'), JSON.stringify({
  world: {
    loader: { assets: { land: { type: 'json', url: '/terrain3d-drone3d-test/hills.json', preload: true } } },
    terrain3d: { field: 'land' },
    drone3d: {
      gravity: 9.81, mods: { meets: ['terrain3d'] },
      drones: { racer: { mass: 0.768, thrust: 60, motor: 0.039, drag: { rotor: [0.3, 0.15, 0.3], air: 0.022 }, turning: [1115, 85, 937], rates: { pitch: rate, yaw: rate, roll: rate }, radius: RADIUS, bounce: 0.3, scrape: 0.2, crash: 6, camera: 30, eye: [0, 0, 0], cg: [0, 0, 0] } },
    },
  },
  prefabs: { engine: { dt: DT }, scenemanager: { out: {} }, loader: {}, drone: { drone: 'racer', pos: [0, 0, 0], rot: [0, 0, 0, 1], vel: [0, 0, 0], spin: [0, 0, 0], thrust: 0, throttle: 0, yaw: 0, pitch: 0, roll: 0, crashed: false } },
  actors: [{ is: 'scenemanager' }, { is: 'loader' }, ...actors],
  plugins: ['scenemanager'],
}))
writeFileSync(join(dir, 'hills.sim.ts'), `
import { scenemanager } from ${path('../scenemanager/scenemanager.sim.ts')}
import { loader } from ${path('../loader/loader.sim.ts')}
import { fly } from ${path('../drone3d/drone3d.sim.ts')}
import file from './hills.scene.json' with { type: 'json' }
export const sim = { scenemanager, loader, drone: { tick: (me, dt, w) => fly(me, w, dt) } }
export const scene = file
`)

test('drones flown at the hills hit them and are never under the land', async () => {
  const top: Scene = {
    prefabs: { engine: { dt: DT }, scenemanager: { scenes: { hills: { file: 'hills.scene.json', suspend: false } }, dt: DT, entry: 'hills', port: 0 } },
    actors: [{ is: 'scenemanager' }],
    plugins: ['scenemanager'],
    seats: 1,
  }
  const child = (await load(boot(top, { scenemanager }), pathToFileURL(dir + '/').href)).get('hills')!
  const land = landOf(field)
  const drones = child.rows.filter(r => r.kind === 'drone')
  let clear = Infinity
  for (let i = 0; i < 600; i++) {
    child.step(DT)
    for (const { data: { pos } } of drones) clear = Math.min(clear, pos[1] - RADIUS - land.height(pos[0], pos[2]))
  }
  expect(clear).toBeGreaterThan(-0.001)
  expect(drones.every(r => r.data.crashed)).toBe(true)
}, 20000)
