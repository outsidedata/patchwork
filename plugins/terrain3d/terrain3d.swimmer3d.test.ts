// terrain3d's mod for swimmer3d, named by the scene's `world.swimmer3d.mods.bed` and `depth`. The test writes a
// manager and a child, which `load` boots as a game's would: hills drowned 30 m deep and more, and a fish in
// them asked down hard and then swum across, which keeps its clearance over the bed terrain3d hands, and a
// second asking nothing, which floats up to its draught under the still surface the bed and the depth make.
// The child's `probe` hands the test its `w`.
import { afterAll, expect, test } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { boot, type Scene, type W } from '#engine/engine.ts'
import { load, mod } from '#addons/scenemanager/scenemanager.addon.ts'
import { scenemanager } from '#plugins/scenemanager/scenemanager.sim.ts'
import { written } from '#plugins/loader/loader.sim.ts'
import { waterOf, type Numbers } from '#plugins/swimmer3d/swimmer3d.sim.ts'
import { depthAt, rawAt, type Field } from './terrain3d.sim.ts'
import { bed, depth } from './terrain3d.swimmer3d.ts'

const DT = 1 / 60
const field: Field = {
  program: { world: 600, hscale: 30, sea: 2, flood: true, out: 'hills', nodes: [{ id: 'hills', op: 'noise', kind: 'simplex', freq: 12, seed: 3 }] },
  analysis: { slopeStep: 1.5, curveStep: 4, positionRadius: 18, occlusionRadius: 30, occlusionSteps: 5, cliffProbe: 12, cliffSlope: 0.5, cliffDrop: 7, flatAngle: 0.03, records: 50000 },
  ground: { layers: [{ name: 'grass', map: 'grass', scale: 30 }] },
  surfaces: {},
  layers: [],
}
written('/terrain3d-swimmer3d-test/sea.json', JSON.stringify(field))

// A quick fish, rising and sinking at 30 m/s, so the bed under it never outruns its clearance.
const K: Numbers = {
  radius: 0.3, accel: 4, turnRate: 6, turnMax: 4, rise: 30, sink: 30, buoyancy: 2, float: 0.1,
  clearance: 1, span: 0.5, bank: 0.1, bankMax: 0.3, pitch: 0.01, pitchMax: 0.4, lean: 8, seekSpeed: 6,
}
const FISH = { pos: [0, 0, 0], yaw: 0, vel: [0, 0, 0], grounded: true, speed: 0, pitch: 0, roll: 0, want: [0, 0, 0], face: null }

const dir = mkdtempSync(join(tmpdir(), 'terrain3d-swimmer3d-'))
const path = (p: string) => JSON.stringify(new URL(p, import.meta.url).pathname)
writeFileSync(join(dir, 'sea.scene.json'), JSON.stringify({
  world: {
    loader: { assets: { land: { type: 'json', url: '/terrain3d-swimmer3d-test/sea.json', preload: true } } },
    terrain3d: { field: 'land' },
    swimmer3d: { kinds: { fish: K }, mods: { bed: 'terrain3d', depth: 'terrain3d' } },
  },
  prefabs: { engine: { dt: DT }, scenemanager: { out: {} }, loader: {}, fish: FISH, probe: {} },
  // One deep fish swum along x asking down hard, one floating up from the deep asking nothing.
  actors: [{ is: 'scenemanager' }, { is: 'loader' }, { is: 'fish', pos: [-150, -5, 20], vel: [6, 0, 0], want: [6, -40, 0] }, { is: 'fish', pos: [40, -12, -40] }, { is: 'probe' }],
  plugins: ['scenemanager'],
}))
writeFileSync(join(dir, 'sea.sim.ts'), `
import { scenemanager } from ${path('../scenemanager/scenemanager.sim.ts')}
import { loader } from ${path('../loader/loader.sim.ts')}
import { swim, waterOf } from ${path('../swimmer3d/swimmer3d.sim.ts')}
import file from './sea.scene.json' with { type: 'json' }
export const sim = {
  scenemanager, loader,
  fish: { tick(me, dt, w) { swim(me, w, dt, waterOf(w)) } },
  probe: { before(_me, _dt, w) { globalThis.terrain3dSwimmer3d = w } },
}
export const scene = file
`)
afterAll(() => rmSync(dir, { recursive: true }))

async function booted() {
  const top: Scene = {
    prefabs: { engine: { dt: DT }, scenemanager: { scenes: { sea: { file: 'sea.scene.json', suspend: false } }, dt: DT, entry: 'sea', port: 0 } },
    actors: [{ is: 'scenemanager' }],
    plugins: ['scenemanager'],
    seats: 1,
  }
  const child = (await load(boot(top, { scenemanager }), pathToFileURL(dir + '/').href)).get('sea')!
  child.step(DT)
  const w = (globalThis as { terrain3dSwimmer3d?: W }).terrain3dSwimmer3d!
  return { child, w, fish: () => child.rows.filter(r => r.kind === 'fish').map(r => r.data) }
}

test('the scene\'s bed and depth are terrain3d\'s, and the water waterOf makes asks them', async () => {
  const { w } = await booted()
  expect(mod(w.world, 'swimmer3d', 'bed')).toBe(bed)
  expect(mod(w.world, 'swimmer3d', 'depth')).toBe(depth)
  const water = waterOf(w)
  for (const [x, z] of [[0, 0], [37.5, -120], [-200, 64]]) {
    expect(water.bed(x, z)).toBe(rawAt(w, x, z))
    expect(water.depth(x, z)).toBe(depthAt(w, x, z))
    // With no surface named the water is still, at the bed and the depth over it: the flood's waterline.
    expect(water.surface(x, z, K.span).y).toBeCloseTo(0, 9)
  }
  expect(waterOf(w)).toBe(water)
})

test('a fish swum low over the drowned hills keeps its clearance over the bed, and one asking nothing floats to its draught', async () => {
  const { child, w, fish } = await booted()
  let least = Infinity, held = 0
  // 20 s at 6 m/s: 120 m over the drowned hills.
  for (let i = 0; i < 1200; i++) {
    child.step(DT)
    const b = fish()[0]
    const over = b.pos[1] - rawAt(w, b.pos[0], b.pos[2])
    if (Math.abs(over - K.clearance) < 1e-9) held++
    least = Math.min(least, over)
  }
  expect(fish()[0].pos[0]).toBeGreaterThan(-40)
  expect(least).toBeGreaterThanOrEqual(K.clearance - 1e-9)
  expect(held).toBeGreaterThan(100)
  const up = fish()[1]
  expect(depthAt(w, up.pos[0], up.pos[2])).toBeGreaterThan(K.float + K.clearance)
  expect(up.pos[1]).toBeCloseTo(-K.float, 9)
})
