// volley3d's `volley` flight word for guns3d, with guns3d's own `tube` feed: a launcher of one round at a time. The
// test writes a manager and one child, `range`, which `load` boots as a game's would: a holder whose rule runs its
// gun each step, a dummy walker ten metres down the line its eye looks along, and volley3d's ledger row. The sheet,
// the moves and the patterns file are written into the loader as a game's files. Its `probe` hands the test the
// child's `w`.
import { afterAll, expect, test } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { boot, type Row, type Scene, type W } from '#engine/engine.ts'
import { load } from '#addons/scenemanager/scenemanager.addon.ts'
import { scenemanager } from '#plugins/scenemanager/scenemanager.sim.ts'
import { written } from '#plugins/loader/loader.sim.ts'
import { pull, pullAt, reload, sight } from '#plugins/guns3d/guns3d.sim.ts'
import type { Entry } from './volley3d.sim.ts'

const DT = 1 / 60
// the kit's release: 0.05 s in, the round's zero 1.2 m along the bore from the gun's zero, the sight 0.3 m along it
// and 0.05 m over it
const RELEASE = { seconds: 0.05, at: [0, 1.2, 0] }
const SIGHT = [0, 0.3, 0.05]
const RELOAD = { length: 2, done: 1.5 }
const POD = { rounds: 1, gap: 1, wait: 30 }
const still = { left: [[0, { gun: 'grip' }, 'linear']] }
const moves: Record<string, object> = {
  ready: { length: 2, loop: true, done: 0, fade: [0.2, 0], hands: still },
  shot: { length: 0.4, loop: false, done: 0, fade: [0, 0], hands: still },
  reload: { length: RELOAD.length, loop: false, done: RELOAD.done, fade: [0, 0], hands: still },
}
const sheet = {
  guns: {
    launcher: {
      item: 'launcher', damage: 40, carry: 'ready', stance: 'stand', rest: null,
      words: {
        aim: { eye: {} },
        trigger: { select: { modes: [{ name: 'single', rounds: 1, move: 'shot', clip: 'safety_off' }] } },
        action: { cycle: { rpm: 60 } },
        feed: { tube: { fire: 'shot', reload: 'reload', count: 'count' } },
        sights: { sight: { carry: 'ready', point: 'sight', fov: 40, in: 0.1 } },
        flight: { volley: { pattern: 'rocket', range: 400, release: RELEASE } },
      },
      look: {},
      points: { stock: { at: [0, 0, 0] }, grip: { at: [0, 0.2, 0] }, sight: { at: SIGHT } },
      moves: Object.fromEntries(Object.keys(moves).map(role => [role, `move ${role}`])),
    },
  },
  holders: {
    holder: { aim: 'aim', sight: { pivot: [0, 1.35, 0], at: [-0.05, 0.21, 0.22] }, hand: 'RightHand', poles: { left: [1, -1, 0], right: [-1, -1, 0] }, points: {} },
  },
  grips: {},
  // a pod on a turret's mount: no sights and no clip, so its rocket leaves from where its aim's line starts, at once;
  // a salvo of one round, then the wait
  mounted: {
    pod: { damage: 40, words: { aim: { eye: {} }, trigger: { hold: { rounds: null } }, action: { salvo: POD }, feed: { none: {} }, flight: { volley: { pattern: 'rocket', range: 400 } } }, look: {} },
  },
}
const patterns = { patterns: { rocket: { speed: 120, life: 3, radius: 0.05, splash: 4, look: {} } } }
const assets: Record<string, { type: string; url: string; preload: boolean }> = {
  guns: { type: 'json', url: '/volley3d-guns3d-test/launcher.guns.json', preload: true },
  volleys: { type: 'json', url: '/volley3d-guns3d-test/volleys.json', preload: true },
}
written(assets.guns.url, JSON.stringify(sheet))
written(assets.volleys.url, JSON.stringify(patterns))
for (const [role, move] of Object.entries(moves)) {
  const url = `/volley3d-guns3d-test/${role}.move.json`
  written(url, JSON.stringify(move))
  assets[`move ${role}`] = { type: 'json', url, preload: true }
}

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
    anim: { kinds: { holder: { reads: { pos: 'pos', yaw: 'yaw', vel: 'vel', grounded: 'grounded', limp: 'limp', aim: 'aim' } } } },
    volley3d: { patterns: 'volleys', hold: 0.5, mods: { shoot: 'hitscan3d', bodies: 'hitscan3d' } },
    guns3d: { sheet: 'guns', hold: 0.5, mods: { body: 'anim', behaviors: ['guns3d', 'chasecamera3d', 'volley3d'] } },
  },
  prefabs: {
    engine: { dt: DT }, scenemanager: { out: {} }, loader: {}, probe: {},
    volley3d: { next: 1, live: [] },
    holder: { pos: [0, 0, 0], yaw: 0, aim: 0, lift: 1.5, look: { yaw: 0, pitch: 0, dist: 2 }, gun: { name: 'launcher' } },
    dummy: { pos: [0, 0, 10], hurt: 0 },
    turret: { pos: [0, 0, 0], lift: 1.5, look: { yaw: 0, pitch: 0, dist: 0 }, modules: { P1: { name: 'pod' } } },
  },
  actors: [{ is: 'scenemanager' }, { is: 'loader' }, { is: 'probe' }, { is: 'volley3d' }, { is: 'holder' }, { is: 'dummy' }, { is: 'turret' }],
  plugins: ['scenemanager'],
}

const dir = mkdtempSync(join(tmpdir(), 'volley3d-guns3d-'))
const path = (p: string) => JSON.stringify(new URL(p, import.meta.url).pathname)
writeFileSync(join(dir, 'range.scene.json'), JSON.stringify(range))
writeFileSync(join(dir, 'range.sim.ts'), `
import { scenemanager } from ${path('../scenemanager/scenemanager.sim.ts')}
import { loader } from ${path('../loader/loader.sim.ts')}
import { volley3d } from ${path('./volley3d.sim.ts')}
import { run, runAt } from ${path('../guns3d/guns3d.sim.ts')}
import file from './range.scene.json' with { type: 'json' }
export const sim = {
  scenemanager, loader, volley3d,
  probe: { before(_me, _dt, w) { globalThis.volleyTest = w } },
  holder: { tick(me, dt, w) { run(me, w, dt) } },
  turret: { tick(me, dt, w) { runAt(me, w, dt, 'modules.P1') } },
  dummy: { acts: { hit(me, _w, _seat, struck) { me.data.hurt += struck.damage } } },
}
export const scene = file
`)
afterAll(() => rmSync(dir, { recursive: true }))

test('a launcher puts one rocket on the ledger from its muzzle toward what the eye covers, it flies to the dummy and hurts it, and the tube fires nothing more until it is reloaded', async () => {
  const child = (await load(boot(structuredClone(top), { scenemanager }), pathToFileURL(dir + '/').href)).get('range')!
  const steps = (n: number) => { for (let i = 0; i < n; i++) child.step(DT) }
  steps(1)
  const w = (globalThis as { volleyTest?: W }).volleyTest!
  const holder = () => child.rows.find((r: Row) => r.kind === 'holder')!
  const dummy = () => child.rows.find((r: Row) => r.kind === 'dummy')!
  const live = () => child.rows.find((r: Row) => r.kind === 'volley3d')!.data.live as Entry[]
  expect(holder().data.gun.loaded).toBe(1)
  expect(holder().data.gun.shown).toEqual(['safety_off', 'count 1'])

  pull(holder(), true, null)
  steps(1)
  pull(holder(), false, null)
  expect(holder().data.gun.loaded).toBe(0)
  expect(holder().data.gun.shown).toEqual(['safety_off', 'count 0'])
  expect(live()).toHaveLength(1)
  const e = live()[0]
  expect([e.from, e.n]).toEqual([holder().id, 1])
  expect(e.skip).toEqual([holder().id])
  // it leaves from the release point placed down the sights: the holder faces +z, so the kit's y is +z, its x (the
  // gun's right) is −x and its z up; the release is 0.9 m along the bore from the sight and 0.05 m under it
  const eye = sight(w, holder()).from
  const off = [0, RELEASE.at[1] - SIGHT[1], RELEASE.at[2] - SIGHT[2]]
  const want = [eye[0] - off[0], eye[1] + off[2], eye[2] + off[1]]
  e.at.forEach((v, i) => expect(v).toBeCloseTo(want[i], 6))
  expect(e.dir[2]).toBeGreaterThan(0.99)
  // fired this step, it waits out the release: it has not moved and meets nothing until the wait is over
  expect(e.age).toBeLessThan(0)
  e.pos.forEach((v, i) => expect(v).toBeCloseTo(want[i], 6))
  steps(2)
  expect(live()[0].age).toBeLessThan(0)
  live()[0].pos.forEach((v, i) => expect(v).toBeCloseTo(want[i], 6))
  expect(dummy().data.hurt).toBe(0)

  // then at 120 m/s it reaches the dummy ten metres off, and hurts it once
  steps(8)
  expect(live()[0].hit?.id).toBe(dummy().id)
  expect(dummy().data.hurt).toBe(40)

  // the tube is empty: a press fires nothing
  pull(holder(), true, null)
  steps(2)
  pull(holder(), false, null)
  expect(holder().data.gun.shots).toBe(1)

  // reloaded, it holds a round at the reload's done and fires again
  reload(holder(), w)
  expect(holder().data.gun.move).toBe('reload')
  steps(Math.ceil(RELOAD.done / DT) + 1)
  expect(holder().data.gun.loaded).toBe(1)
  // a loaded tube is not reloaded
  steps(Math.ceil((RELOAD.length - RELOAD.done) / DT) + 1)
  reload(holder(), w)
  expect(holder().data.gun.move).toBe('')
  pull(holder(), true, null)
  steps(1)
  expect(holder().data.gun.shots).toBe(2)
  expect(live().map(x => x.n)).toContain(2)
})

test('a pod on a mount launches its rocket from where its aim line starts, at once, toward what the line covers, and held fires again only after its salvo\'s wait', async () => {
  const child = (await load(boot(structuredClone(top), { scenemanager }), pathToFileURL(dir + '/').href)).get('range')!
  const steps = (n: number) => { for (let i = 0; i < n; i++) child.step(DT) }
  steps(1)
  const turret = () => child.rows.find((r: Row) => r.kind === 'turret')!
  const dummy = () => child.rows.find((r: Row) => r.kind === 'dummy')!
  const live = () => child.rows.find((r: Row) => r.kind === 'volley3d')!.data.live as Entry[]
  pullAt(turret(), 'modules.P1', true, null)
  steps(1)
  expect(live()).toHaveLength(1)
  const e = live()[0]
  expect([e.from, e.n]).toEqual([turret().id, 1])
  // chasecamera3d's eye at dist 0 is the turret's pivot, its pos lifted 1.5 m, looking along +z
  e.at.forEach((v, i) => expect(v).toBeCloseTo([0, 1.5, 0][i], 6))
  expect(e.dir[2]).toBeGreaterThan(0.99)
  expect(e.age).toBeGreaterThanOrEqual(0)
  steps(8)
  expect(live()[0].hit?.id).toBe(dummy().id)
  expect(dummy().data.hurt).toBe(40)
  // held on: nothing more until the salvo's wait from the first round has run
  steps(POD.wait - 11)
  expect(turret().data.modules.P1.shots).toBe(1)
  steps(3)
  expect(turret().data.modules.P1.shots).toBe(2)
})
