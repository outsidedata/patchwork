// world3d's mod for motion3d, named by the scene's `world.motion3d.mods.spaces` and `faces`. The test writes a manager
// and one child, `yard`, which `load` boots as a game's would: its place `yard`'s spaces file, a ledge zone standing at
// [3, 0.5, 9] turned 0.4, and its shapes file, a wall box and a ramp plane. Each space and side world3d hands is the one
// shapes3d hands for a row of the same kind standing in the same place, but numbered by the place's word.
import { afterAll, expect, test } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { boot, type Row, type Scene, type W } from '#engine/engine.ts'
import { load, modsOf } from '#addons/scenemanager/scenemanager.addon.ts'
import { scenemanager } from '#plugins/scenemanager/scenemanager.sim.ts'
import { written } from '#plugins/loader/loader.sim.ts'
import { boxFaces, spaces as rowSpaces } from '#plugins/shapes3d/shapes3d.motion3d.ts'
import { faces, spaces } from './world3d.motion3d.ts'

const DT = 1 / 60
const at = '/world3d-motion3d-test/'
const ledge = {
  shape: { box: { size: [4, 2.872, 1.2] } },
  points: { Lip: { line: { from: [-2, 2.654, 0.6], to: [2, 2.654, 0.6] } } },
  activities: ['ledge'],
  data: { motion3d: { autoChange: true } },
}
const wall = { shape: { box: { size: [4, 3, 0.5] } } }
written(`${at}yard.spaces.json`, JSON.stringify({ things: { 'yard ledge': { kind: 'demo/ledgezone', space: 'ledgezone', ...ledge, pos: [3, 0.5, 9], yaw: 0.4 } } }))
written(`${at}yard.shapes3d.json`, JSON.stringify({
  kinds: { wall, ramp: { shape: { plane: { size: [2, 3], tilt: 0.4 } } } },
  shapes: [{ kind: 'wall', pos: [0, 0, 5], yaw: 0.3 }, { kind: 'ramp', pos: [0, 1, -5], yaw: 0 }],
}))

const yard = {
  world: {
    loader: { assets: {
      'yard.spaces': { type: 'json', url: `${at}yard.spaces.json`, preload: true },
      'yard.shapes3d': { type: 'json', url: `${at}yard.shapes3d.json`, preload: true },
    } },
    world3d: { place: 'yard' },
    motion3d: { mods: { spaces: ['world3d'], faces: ['world3d'] } },
  },
  prefabs: { engine: { dt: DT }, scenemanager: { out: {} }, loader: {}, probe: {} },
  actors: [{ is: 'scenemanager' }, { is: 'loader' }, { is: 'probe' }],
  plugins: ['scenemanager'],
}

const dir = mkdtempSync(join(tmpdir(), 'world3d-motion3d-'))
const path = (p: string) => JSON.stringify(new URL(p, import.meta.url).pathname)
writeFileSync(join(dir, 'yard.scene.json'), JSON.stringify(yard))
writeFileSync(join(dir, 'yard.sim.ts'), `
import { scenemanager } from ${path('../scenemanager/scenemanager.sim.ts')}
import { loader } from ${path('../loader/loader.sim.ts')}
import file from './yard.scene.json' with { type: 'json' }
export const sim = { scenemanager, loader, probe: { before(_me, _dt, w) { globalThis.world3dMotion = w } } }
export const scene = file
`)
afterAll(() => rmSync(dir, { recursive: true }))

const manager: Scene = {
  prefabs: { engine: { dt: DT }, scenemanager: { scenes: { yard: { file: 'yard.scene.json', suspend: false } }, dt: DT, entry: 'yard', port: 0 } },
  actors: [{ is: 'scenemanager' }],
  plugins: ['scenemanager'],
  seats: 1,
}

async function booted() {
  const child = (await load(boot(structuredClone(manager), { scenemanager }), pathToFileURL(dir + '/').href)).get('yard')!
  child.step(DT)
  return (globalThis as { world3dMotion?: W }).world3dMotion!
}

// shapes3d's answer for a row of `kind` standing as `data` says, in a world of that one row
const asRow = (kind: string, k: object, data: Record<string, unknown>, at: number[]) =>
  rowSpaces({ world: { shapes3d: { kinds: { [kind]: k } } }, all: (n: string) => n === kind ? [{ id: 7, kind, data } as Row] : [] } as never, at)

test('the scene\'s spaces and faces mods are world3d\'s', async () => {
  const w = await booted()
  expect(modsOf(w.world, 'motion3d', 'spaces')).toEqual([spaces])
  expect(modsOf(w.world, 'motion3d', 'faces')).toEqual([faces])
})

test('a place\'s space is shapes3d\'s space of a row standing where its thing stands, by its own word', async () => {
  const w = await booted()
  for (const at of [[3, 1, 9], [3, 4, 9], [10, 1, 9]]) {
    const [s] = spaces(w, at)
    const [r] = asRow('ledgezone', ledge, { pos: [3, 0.5, 9], yaw: 0.4 }, at)
    expect(s).toEqual({ ...r, id: 'world3d:yard ledge' })
  }
  expect(spaces(w, [3, 1, 9])[0].holds).toBe(true)
  expect(spaces(w, [3, 4, 9])[0].holds).toBe(false)
})

test('a place\'s boxes hand their sides as a solid box row\'s do; its ramp hands none', async () => {
  const w = await booted()
  expect(faces(w, [0, 0, 3], 5)).toEqual(boxFaces(wall, { data: { pos: [0, 0, 5], yaw: 0.3 } }, 'world3d:0', [0, 0, 3], 5))
  expect(faces(w, [0, 0, 3], 5)).toHaveLength(4)
  expect(faces(w, [0, 0, 60], 5)).toEqual([])
})
