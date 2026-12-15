// guns3d's second path: guns on the mounts of a turret, no hands, no moves, no holder. The test writes a manager and one
// child, `range`, which `load` boots as a game's would: a turret whose rule runs the gun on each of its mounts, at
// `modules.L1` and `modules.R1`, each step, and a dummy walker ten metres down the line its eye looks along. Its words
// are guns3d's own (`hold`, `spin`, `charge`, `cycle`, `salvo`, `box`, `none`), hitscan3d's (`hitscan`) and chasecamera3d's (`eye`).
import { afterAll, expect, test } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { boot, type Row, type Scene } from '#engine/engine.ts'
import { load } from '#addons/scenemanager/scenemanager.addon.ts'
import { scenemanager } from '#plugins/scenemanager/scenemanager.sim.ts'
import { written } from '#plugins/loader/loader.sim.ts'
import { pullAt } from './guns3d.sim.ts'

const DT = 1 / 60
const SPIN = { up: 0.5, down: 1, fire: 0.5 }
const CHARGE = 0.5
const SALVO = { rounds: 3, gap: 10, wait: 100 }
const shot = { aim: { eye: {} }, trigger: { hold: { rounds: null } }, flight: { hitscan: { speed: 900, range: 300 } } }
const sheet = {
  guns: {}, holders: {}, grips: {},
  mounted: {
    minigun: { damage: 2, words: { ...shot, charge: { spin: SPIN }, action: { cycle: { rpm: 600 } }, feed: { box: { size: 100 } } }, look: {} },
    rail: { damage: 50, words: { ...shot, charge: { charge: { time: CHARGE } }, action: { cycle: { rpm: 600 } }, feed: { box: { size: 3 } } }, look: {} },
    launcher: { damage: 0, words: { ...shot, action: { salvo: SALVO }, feed: { none: {} } }, look: {} },
  },
}
const assets = { guns: { type: 'json', url: '/guns3d-mounted-test/turret.guns.json', preload: true } }
written(assets.guns.url, JSON.stringify(sheet))

const top: Scene = {
  prefabs: { engine: { dt: DT }, scenemanager: { scenes: { range: { file: 'range.scene.json', suspend: false } }, dt: DT, entry: 'range', port: 0 } },
  actors: [{ is: 'scenemanager' }],
  plugins: ['scenemanager'],
  seats: 1,
}
const range = {
  world: {
    seed: 7,
    loader: { assets },
    walker: { kinds: { dummy: { radius: 0.3, height: 1.8 } } },
    hitscan3d: { kinds: { dummy: {} }, rewind: 0, mods: { bodies: 'walker' } },
    guns3d: { sheet: 'guns', hold: 0.5, mods: { behaviors: ['guns3d', 'hitscan3d', 'chasecamera3d'] } },
  },
  prefabs: {
    engine: { dt: DT }, scenemanager: { out: {} }, loader: {},
    turret: { pos: [0, 0, 0], lift: 1.5, look: { yaw: 0, pitch: 0, dist: 0 }, modules: { L1: { name: 'minigun' }, R1: { name: 'rail' }, S1: { name: 'launcher' } } },
    dummy: { pos: [0, 0, 10], hurt: 0 },
  },
  actors: [{ is: 'scenemanager' }, { is: 'loader' }, { is: 'turret' }, { is: 'dummy' }],
  plugins: ['scenemanager'],
}

const dir = mkdtempSync(join(tmpdir(), 'guns3d-mounted-'))
const path = (p: string) => JSON.stringify(new URL(p, import.meta.url).pathname)
writeFileSync(join(dir, 'range.scene.json'), JSON.stringify(range))
writeFileSync(join(dir, 'range.sim.ts'), `
import { scenemanager } from ${path('../scenemanager/scenemanager.sim.ts')}
import { loader } from ${path('../loader/loader.sim.ts')}
import { runAt } from ${path('./guns3d.sim.ts')}
import file from './range.scene.json' with { type: 'json' }
export const sim = {
  scenemanager, loader,
  turret: { tick(me, dt, w) { runAt(me, w, dt, 'modules.L1'); runAt(me, w, dt, 'modules.R1'); runAt(me, w, dt, 'modules.S1') } },
  dummy: { acts: { hit(me, _w, _seat, struck) { me.data.hurt += struck.damage } } },
}
export const scene = file
`)
afterAll(() => rmSync(dir, { recursive: true }))

test('a turret holds both triggers: the spun gun fires nothing until its barrels are up, then faster as they spin, and the charged gun fires a round each charge until its box is dry', async () => {
  const child = (await load(boot(structuredClone(top), { scenemanager }), pathToFileURL(dir + '/').href)).get('range')!
  const steps = (n: number) => { for (let i = 0; i < n; i++) child.step(DT) }
  steps(1)
  const turret = () => child.rows.find((r: Row) => r.kind === 'turret')!
  const dummy = () => child.rows.find((r: Row) => r.kind === 'dummy')!
  const mini = () => turret().data.modules.L1, rail = () => turret().data.modules.R1

  // armed on its mount: the box full, the barrels and the charge at rest
  expect(mini().ammo).toBe(100)
  expect(mini().spin).toBe(0)
  expect(rail().charge).toBe(0)

  pullAt(turret(), 'modules.L1', true, null)
  pullAt(turret(), 'modules.R1', true, null)
  // the barrels reach `fire` at fire × up seconds: none before
  steps(Math.floor((SPIN.fire * SPIN.up) / DT) - 1)
  expect(mini().shots).toBe(0)
  expect(rail().shots).toBe(0)

  // spun up, it fires into the dummy, each round off the box; the second half second, at full spin, lets more go
  // than the first, coming up to speed
  steps(Math.ceil(0.5 / DT) - Math.floor((SPIN.fire * SPIN.up) / DT) + 1)
  const early = mini().shots
  expect(early).toBeGreaterThan(0)
  steps(Math.ceil(0.5 / DT))
  const late = mini().shots - early
  expect(late).toBeGreaterThan(early)
  expect(mini().ammo).toBe(100 - mini().shots)
  expect(mini().fired.at(-1).what).toBe('body')
  expect(mini().fired.at(-1).move).toBeUndefined()

  // the rail let one charged round go at each charge, three in its box, and then nothing more
  steps(Math.ceil(2 / DT))
  expect(rail().shots).toBe(3)
  expect(rail().ammo).toBe(0)
  expect(dummy().data.hurt).toBe(2 * mini().shots + 50 * 3)

  // let go, the barrels spin down and the charge empties
  pullAt(turret(), 'modules.L1', false, null)
  pullAt(turret(), 'modules.R1', false, null)
  steps(Math.ceil(SPIN.down / DT) + 1)
  expect(mini().spin).toBe(0)
  expect(rail().charge).toBe(0)
})

test('a salvo gun held lets go `rounds` rounds `gap` steps apart, then waits `wait` steps from the last, and a salvo cut short waits `wait` again', async () => {
  const child = (await load(boot(structuredClone(top), { scenemanager }), pathToFileURL(dir + '/').href)).get('range')!
  const turret = () => child.rows.find((r: Row) => r.kind === 'turret')!
  child.step(DT)
  // the steps, counted from the press, on which a round went
  const at: number[] = []
  let step = 0
  const steps = (n: number) => {
    for (let i = 0; i < n; i++, step++) {
      const before = turret().data.modules.S1.shots
      child.step(DT)
      if (turret().data.modules.S1.shots > before) at.push(step)
    }
  }
  pullAt(turret(), 'modules.S1', true, null)
  steps(1 + 2 * (SALVO.wait + 2 * SALVO.gap))
  const { rounds, gap, wait } = SALVO
  const cycle = wait + (rounds - 1) * gap
  expect(at).toEqual([0, gap, 2 * gap, cycle, cycle + gap, cycle + 2 * gap, 2 * cycle])

  // let go after one round of the next salvo: it ends there, and the next salvo's first round comes `wait` steps after that round
  pullAt(turret(), 'modules.S1', false, null)
  steps(5)
  pullAt(turret(), 'modules.S1', true, null)
  at.length = 0
  steps(wait + 3 * gap)
  expect(at).toEqual([2 * cycle + wait, 2 * cycle + wait + gap, 2 * cycle + wait + 2 * gap])
  expect(turret().data.modules.S1.salvo).toBe(0)
})
