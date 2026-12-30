// volley3d's mod for archer3d, on a manager and one child the test writes: shapes3d's walls, met by hitscan3d, and
// volley3d's ledger. An archer pressed up against a wall shoots the wall, and one with a wall between it and its camera
// shoots what is ahead of it.
import { afterAll, expect, test } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { boot, type Scene, type W } from '#engine/engine.ts'
import { load, mod } from '#addons/scenemanager/scenemanager.addon.ts'
import { scenemanager } from '#plugins/scenemanager/scenemanager.sim.ts'
import { written } from '#plugins/loader/loader.sim.ts'
import type { Loose } from '#plugins/archer3d/archer3d.sim.ts'

const DT = 1 / 60, url = '/volley3d-archer3d-test/flights.json'
written(url, JSON.stringify({ patterns: { arrow: { speed: 50, g: 9.8, life: 3, look: {} } } }))
const dir = mkdtempSync(join(tmpdir(), 'volley3d-archer3d-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
const path = (p: string) => JSON.stringify(new URL(p, import.meta.url).pathname)
writeFileSync(join(dir, 'yard.scene.json'), JSON.stringify({
  world: {
    loader: { assets: { flights: { type: 'json', url, preload: true } } },
    shapes3d: { kinds: { wall: { shape: { box: { size: [4, 3, 0.2] } } } } },
    hitscan3d: { kinds: {}, rewind: 0, mods: { solids: 'shapes3d', behaviors: 'shapes3d' } },
    volley3d: { patterns: 'flights', hold: 1, mods: { shoot: 'hitscan3d' } },
    archer3d: { mods: { loose: 'volley3d' } },
  },
  prefabs: { engine: { dt: DT }, scenemanager: { out: {} }, loader: {}, probe: {}, volley3d: { next: 1, live: [] }, wall: { pos: [0, 0, 0], yaw: 0 } },
  // an archer at the origin looks along +z: a wall at its chest, 0.35 m off; one 1.5 m behind its back at x 10; and one 20 m ahead there
  actors: [{ is: 'scenemanager' }, { is: 'loader' }, { is: 'probe' }, { is: 'volley3d' }, { is: 'wall', pos: [0, 0, 0.45] }, { is: 'wall', pos: [10, 0, -1.5] }, { is: 'wall', pos: [10, 0, 20] }],
  plugins: ['scenemanager'],
}))
writeFileSync(join(dir, 'yard.sim.ts'), `
import { scenemanager } from ${path('../scenemanager/scenemanager.sim.ts')}
import { loader } from ${path('../loader/loader.sim.ts')}
import { volley3d } from ${path('./volley3d.sim.ts')}
import file from './yard.scene.json' with { type: 'json' }
export const sim = { scenemanager, loader, volley3d, wall: {}, probe: { before(_me, _dt, w) { globalThis.looseTest = w } } }
export const scene = file
`)

test('the wall at the archer\'s chest is hit on its near face; one behind its back is never aimed at', async () => {
  const top: Scene = {
    prefabs: { engine: { dt: DT }, scenemanager: { scenes: { yard: { file: 'yard.scene.json', suspend: false } }, dt: DT, entry: 'yard', port: 0 } },
    actors: [{ is: 'scenemanager' }], plugins: ['scenemanager'], seats: 1,
  }
  const truth = boot(top, { scenemanager })
  await load(truth, pathToFileURL(join(dir, 'game.html')).href)
  truth.step(DT)
  const w = (globalThis as unknown as { looseTest: W }).looseTest
  const loose = mod<(w: W) => Loose>(w.world, 'archer3d', 'loose')!(w)
  expect(loose.flights).toEqual(['arrow'])
  for (const [n, x] of [0, 10].entries()) {
    loose.fire({ flight: 'arrow', at: [x, 1.5, 0.2], line: { from: [x - 0.5, 1.6, -2.5], dir: [0, 0, 1] }, range: 100, from: 99, n, damage: 1 })
  }
  for (let i = 0; i < 30; i++) truth.step(DT)
  const [near, far] = w.find('volley3d').data.live
  expect(near.hit.what).toBe('solid')
  expect(near.hit.point[2]).toBeCloseTo(0.35)
  expect(far.hit.what).toBe('solid')
  expect(far.hit.point[2]).toBeCloseTo(19.9)
})
