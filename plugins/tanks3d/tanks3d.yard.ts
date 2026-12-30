// A yard to drive tanks3d's vehicles in, for the tests of tanks3d and of its mods: `drive(run)` writes a manager and one
// child to a temp folder, boots them through `load` as a game's would, with the library's M1A2 facts
// (`tanks3d.test.facts.json`, as pro-ng wrote them) and `TANKS` laid under the run's own `world`, spawns one tank at
// `at` turned `yaw`, plays the run's script of presses for `seconds`, and hands back each step's `measure`.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { boot, type Row, type Scene, type Truth, type W } from '#engine/engine.ts'
import { load } from '#addons/scenemanager/scenemanager.addon.ts'
import { scenemanager } from '#plugins/scenemanager/scenemanager.sim.ts'
import { written } from '#plugins/loader/loader.sim.ts'
import { measure, place } from './tanks3d.sim.ts'

export const DT = 1 / 60
const FACTS = '/tanks3d-test/m1a2.facts.json'
written(FACTS, readFileSync(new URL('./tanks3d.test.facts.json', import.meta.url), 'utf8'))

export const TANKS = {
  kinds: ['tank'], gravity: 9.81, climb: 1, grip: 0.6, steps: 4,
  vehicles: {
    m1a2: {
      facts: 'facts',
      engine: { forward: 18.6, reverse: 11, pivot: 2.5, turn: 0.3, accel: 1.4, brake: 4, spin: 50 },
      suspension: { frequency: 1.2, damping: 0.35, stop: 10 },
      hull: { frequency: 3, damping: 0.5, scrape: 0.6 },
      slew: { turret: 40, gun: 25 },
    },
  },
}

type Press = { t: number; throttle?: number; steer?: number; brake?: boolean; aim?: number[] }
type Run = { world?: Record<string, any>; actors?: any[]; prefabs?: Record<string, any>; at?: number[]; yaw?: number; script: Press[]; seconds: number; every?: (w: W, me: Row, t: number) => void }

const path = (p: string) => JSON.stringify(new URL(p, import.meta.url).pathname)

export async function drive(run: Run) {
  const top: Scene = {
    prefabs: { engine: { dt: DT }, scenemanager: { scenes: { yard: { file: 'yard.scene.json', suspend: false } }, dt: DT, entry: 'yard', port: 0 } },
    actors: [{ is: 'scenemanager' }],
    plugins: ['scenemanager'],
    seats: 1,
  }
  const tanks = structuredClone(TANKS)
  const { tanks3d: extra, loader: more, ...world } = run.world ?? {}
  const yard = {
    world: { loader: { assets: { facts: { type: 'json', url: FACTS, preload: true }, ...(more?.assets ?? {}) } }, tanks3d: { ...tanks, ...(extra ?? {}) }, ...world },
    prefabs: {
      engine: { dt: DT }, scenemanager: { out: {} }, loader: {}, probe: {},
      tank: { vehicle: 'm1a2', pos: [0, 0, 0], rot: [0, 0, 0, 1], throttle: 0, steer: 0, brake: false, aim: [0, 0], turret: 0, gun: 0, band: [0, 0], travel: [0, 0], arms: [], loads: [] },
      ...(run.prefabs ?? {}),
    },
    actors: [{ is: 'scenemanager' }, { is: 'loader' }, { is: 'probe' }, ...(run.actors ?? [])],
    plugins: ['scenemanager'],
  }
  const dir = mkdtempSync(join(tmpdir(), 'tanks3d-'))
  writeFileSync(join(dir, 'yard.scene.json'), JSON.stringify(yard))
  writeFileSync(join(dir, 'yard.sim.ts'), `
import { scenemanager } from ${path('../scenemanager/scenemanager.sim.ts')}
import { loader } from ${path('../loader/loader.sim.ts')}
import file from './yard.scene.json' with { type: 'json' }
export const sim = {
  scenemanager, loader,
  ...Object.fromEntries((file.world.shapes3d ? Object.keys(file.world.shapes3d.kinds) : []).map(k => [k, {}])),
  probe: { before(_me, _dt, w) { globalThis.tanks3dYard = w } },
}
export const scene = file
`)
  const child: Truth = (await load(boot(structuredClone(top), { scenemanager }), pathToFileURL(dir + '/').href)).get('yard')!
  child.step(DT)
  const w = (globalThis as { tanks3dYard?: W }).tanks3dYard!
  const me = w.spawn('tank', {})
  place(me, w, run.at ?? [0, 0], run.yaw ?? 0)
  const { step } = await import('./tanks3d.sim.ts')
  const samples: { t: number; m: ReturnType<typeof measure>; pos: number[] }[] = []
  const steps = Math.round(run.seconds / DT)
  for (let i = 0; i < steps; i++) {
    const t = i * DT
    const press = [...run.script].reverse().find(p => p.t <= t) ?? { t: 0 }
    me.data.throttle = press.throttle ?? 0
    me.data.steer = press.steer ?? 0
    me.data.brake = press.brake ?? false
    me.data.aim = press.aim ?? me.data.aim
    step(me, w, DT)
    run.every?.(w, me, t)
    samples.push({ t, m: measure(me), pos: [...me.data.pos] })
  }
  rmSync(dir, { recursive: true })
  return { w, me, samples }
}

