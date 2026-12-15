// terrain3d's mod for flyer3d, named by the scene's `world.flyer3d.mods.height`. The test writes a
// manager and two children, which `load` boots as a game's would, each with a bird flying low and fast
// across the land: over hills, where it holds its clearance over the land, and over a flooded sea, where
// it holds it over the water's surface and not over the bed far below. Each child's `probe` hands the
// test its `w`.
import { afterAll, expect, test } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { boot, type Scene, type Truth, type W } from '#engine/engine.ts'
import { load, mod } from '#addons/scenemanager/scenemanager.addon.ts'
import { scenemanager } from '#plugins/scenemanager/scenemanager.sim.ts'
import { written } from '#plugins/loader/loader.sim.ts'
import { airOf, type Numbers } from '#plugins/flyer3d/flyer3d.sim.ts'
import { heightAt, rawAt, type Field, type Program } from './terrain3d.sim.ts'
import { height } from './terrain3d.flyer3d.ts'

const DT = 1 / 60
const fieldOf = (program: Partial<Program>): Field => ({
  program: { world: 600, hscale: 30, sea: 0.5, flood: false, out: 'hills', nodes: [{ id: 'hills', op: 'noise', kind: 'simplex', freq: 12, seed: 3 }], ...program },
  analysis: { slopeStep: 1.5, curveStep: 4, positionRadius: 18, occlusionRadius: 30, occlusionSteps: 5, cliffProbe: 12, cliffSlope: 0.5, cliffDrop: 7, flatAngle: 0.03, records: 50000 },
  ground: { layers: [{ name: 'grass', map: 'grass', scale: 30 }] },
  surfaces: {},
  layers: [],
})
// Hills, and the same hills drowned 30 m deep and more.
written('/terrain3d-flyer3d-test/hills.json', JSON.stringify(fieldOf({})))
written('/terrain3d-flyer3d-test/sea.json', JSON.stringify(fieldOf({ sea: 2, flood: true })))

// A fast low bird: climbs at 40 m/s, so hills this steep never outrun its clearance.
const K: Numbers = {
  radius: 0.4, accel: 3, turnRate: 6, turnMax: 4, climb: 40, dive: 10, clearance: 3, ceiling: 80,
  bank: 0.15, bankMax: 0.9, pitch: 0.05, pitchMax: 0.6, lean: 8, perch: 0.3, seekSpeed: 12,
}
const BIRD = { pos: [0, 0, 0], yaw: 0, vel: [0, 0, 0], grounded: false, speed: 0, pitch: 0, roll: 0, want: [0, 0, 0], face: null }

const dir = mkdtempSync(join(tmpdir(), 'terrain3d-flyer3d-'))
const path = (p: string) => JSON.stringify(new URL(p, import.meta.url).pathname)
for (const name of ['hills', 'sea']) {
  const scene = {
    world: {
      loader: { assets: { land: { type: 'json', url: `/terrain3d-flyer3d-test/${name}.json`, preload: true } } },
      terrain3d: { field: 'land' },
      flyer3d: { kinds: { bird: K }, mods: { height: 'terrain3d' } },
    },
    prefabs: { engine: { dt: DT }, scenemanager: { out: {} }, loader: {}, bird: BIRD, probe: {} },
    // Low over the land, asking to fly level at 15 m/s along x and a little down, so the clearance is
    // what holds it up.
    actors: [{ is: 'scenemanager' }, { is: 'loader' }, { is: 'bird', pos: [-150, name === 'sea' ? 20 : 60, 20], vel: [15, 0, 0], want: [15, -2, 0] }, { is: 'probe' }],
    plugins: ['scenemanager'],
  }
  writeFileSync(join(dir, `${name}.scene.json`), JSON.stringify(scene))
  writeFileSync(join(dir, `${name}.sim.ts`), `
import { scenemanager } from ${path('../scenemanager/scenemanager.sim.ts')}
import { loader } from ${path('../loader/loader.sim.ts')}
import { airOf, fly } from ${path('../flyer3d/flyer3d.sim.ts')}
import file from './${name}.scene.json' with { type: 'json' }
export const sim = {
  scenemanager, loader,
  bird: { tick(me, dt, w) { fly(me, w, dt, airOf(w)) } },
  probe: { before(_me, _dt, w) { globalThis.terrain3dFlyer3d = w } },
}
export const scene = file
`)
}
afterAll(() => rmSync(dir, { recursive: true }))

const run = (t: Truth, k: number, each: () => void) => { for (let i = 0; i < k; i++) { t.step(DT); each() } }
async function booted(name: string) {
  const top: Scene = {
    prefabs: { engine: { dt: DT }, scenemanager: { scenes: { [name]: { file: `${name}.scene.json`, suspend: false } }, dt: DT, entry: name, port: 0 } },
    actors: [{ is: 'scenemanager' }],
    plugins: ['scenemanager'],
    seats: 1,
  }
  const child = (await load(boot(top, { scenemanager }), pathToFileURL(dir + '/').href)).get(name)!
  child.step(DT)
  const w = (globalThis as { terrain3dFlyer3d?: W }).terrain3dFlyer3d!
  return { child, w, bird: () => child.rows.find(r => r.kind === 'bird')!.data }
}

test('the scene\'s height is terrain3d\'s, and the air airOf makes asks it', async () => {
  const { w } = await booted('hills')
  expect(mod(w.world, 'flyer3d', 'height')).toBe(height)
  for (const [x, z] of [[0, 0], [37.5, -120], [-200, 64]]) expect(airOf(w).height(x, z)).toBe(heightAt(w, x, z))
  expect(airOf(w)).toBe(airOf(w))
})

test('a bird flown low over the hills holds its clearance over the land', async () => {
  const { child, w, bird } = await booted('hills')
  let least = Infinity, rose = 0, held = 0
  // 20 s at 15 m/s: 300 m across the hills.
  run(child, 1200, () => {
    const b = bird()
    const over = b.pos[1] - heightAt(w, b.pos[0], b.pos[2])
    if (b.vel[1] > 1) rose++
    if (Math.abs(over - K.clearance) < 1e-9) held++
    least = Math.min(least, over)
  })
  const b = bird()
  expect(b.grounded).toBe(false)
  expect(b.pos[0]).toBeGreaterThan(140)
  expect(least).toBeGreaterThanOrEqual(K.clearance - 1e-9)
  // It came down to the clearance and was lifted over rises in the land, not flown high over them.
  expect(rose).toBeGreaterThan(10)
  expect(held).toBeGreaterThan(10)
})

test('a bird flown low over a flooded sea holds its clearance over the water\'s surface, far over the bed', async () => {
  const { child, w, bird } = await booted('sea')
  let least = Infinity
  run(child, 1200, () => { const b = bird(); least = Math.min(least, b.pos[1] - heightAt(w, b.pos[0], b.pos[2])) })
  const b = bird()
  expect(heightAt(w, b.pos[0], b.pos[2])).toBe(0)
  expect(rawAt(w, b.pos[0], b.pos[2])).toBeLessThan(-25)
  expect(least).toBeGreaterThanOrEqual(K.clearance - 1e-9)
  expect(b.pos[1]).toBeCloseTo(K.clearance, 9)
})
