// ocean3d's mod for swimmer3d, named by the scene's `world.swimmer3d.mods.surface`. The test writes a manager
// and a child, which `load` boots as a game's would: a sea of its own over a bed 40 m down (a plugin `land` of
// the test's own hands the bed and the depth, shipped in the child's folder as a game's own is), and a fish
// floating in it asking nothing. The surface the water hands is ocean3d's `floatAt` over the kind's span; the
// fish rides it as the sea's clock runs, its belly its draught under the crest every seat draws, and leans with
// its swell. The child's `probe` hands the test its `w`.
import { afterAll, expect, test } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { boot, type Scene, type W } from '#engine/engine.ts'
import { load, mod } from '#addons/scenemanager/scenemanager.addon.ts'
import { scenemanager } from '#plugins/scenemanager/scenemanager.sim.ts'
import { waterOf, type Numbers } from '#plugins/swimmer3d/swimmer3d.sim.ts'
import { floatAt, type Sea } from './ocean3d.sim.ts'
import { surface } from './ocean3d.swimmer3d.ts'

const DT = 1 / 60
const SEA: Sea = {
  windSpeed: 9, windDeg: 30, fetchKm: 300, swellScale: 0.4, swellDeg: 65, amp: 0.35, chop: 1.1, foamRecovery: 0.35, seed: 731,
  patches: [250, 17, 5], shoalDepth: 60, shoalFloor: 0, repeat: 200,
}
// A body that rises and sinks fast enough to ride every crest of this sea.
const K: Numbers = {
  radius: 0.4, accel: 3, turnRate: 6, turnMax: 4, rise: 20, sink: 20, buoyancy: 1, float: 0.3,
  clearance: 1, span: 1.5, bank: 0.1, bankMax: 0.3, pitch: 0, pitchMax: 0.6, lean: 30, seekSpeed: 2,
}
const FISH = { pos: [0, 0, 0], yaw: 0, vel: [0, 0, 0], grounded: true, speed: 0, pitch: 0, roll: 0, want: [0, 0], face: null }

const dir = mkdtempSync(join(tmpdir(), 'ocean3d-swimmer3d-'))
const path = (p: string) => JSON.stringify(new URL(p, import.meta.url).pathname)
writeFileSync(join(dir, 'sea.scene.json'), JSON.stringify({
  world: {
    ocean3d: SEA,
    shipped: { plugins: ['land'] },
    swimmer3d: { kinds: { fish: K }, mods: { bed: 'land', depth: 'land', surface: 'ocean3d' } },
  },
  prefabs: { engine: { dt: DT }, scenemanager: { out: {} }, ocean3d: { t: 0 }, fish: FISH, probe: {} },
  actors: [{ is: 'scenemanager' }, { is: 'ocean3d' }, { is: 'fish', pos: [12, -0.3, -7] }, { is: 'probe' }],
  plugins: ['scenemanager'],
}))
writeFileSync(join(dir, 'sea.sim.ts'), `
import { scenemanager } from ${path('../scenemanager/scenemanager.sim.ts')}
import { ocean3d } from ${path('./ocean3d.sim.ts')}
import { swim, waterOf } from ${path('../swimmer3d/swimmer3d.sim.ts')}
import file from './sea.scene.json' with { type: 'json' }
export const sim = {
  scenemanager, ocean3d,
  fish: { after(me, dt, w) { swim(me, w, dt, waterOf(w)) } },
  probe: { before(_me, _dt, w) { globalThis.ocean3dSwimmer3d = w } },
}
export const scene = file
`)
mkdirSync(join(dir, 'plugins', 'land'), { recursive: true })
writeFileSync(join(dir, 'plugins', 'land', 'land.swimmer3d.ts'), 'export const bed = () => -40\nexport const depth = () => 40\n')
writeFileSync(join(dir, 'plugins', 'land', 'land.plugin.ts'), 'export function land() { return {} }\n')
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
  const w = (globalThis as { ocean3dSwimmer3d?: W }).ocean3dSwimmer3d!
  return { child, w, fish: () => child.rows.find(r => r.kind === 'fish')!.data }
}

test('the scene\'s surface is ocean3d\'s, and the water waterOf makes hands floatAt over the kind\'s span', async () => {
  const { w } = await booted()
  expect(mod(w.world, 'swimmer3d', 'surface')).toBe(surface)
  const water = waterOf(w)
  for (const [x, z] of [[0, 0], [37.5, -120], [-200, 64]]) {
    expect(water.surface(x, z, K.span)).toEqual(floatAt(w, x, z, K.span, { depth: () => 40 }))
  }
})

test('a fish asking nothing floats on the sea as its clock runs, its draught under the crest, and leans with the swell', async () => {
  const { child, w, fish } = await booted()
  let off = 0, rode = Infinity, ride = -Infinity, leaned = 0
  // 20 s of the sea's clock, the fish swimming after ocean3d has moved it each step
  for (let i = 0; i < 1200; i++) {
    child.step(DT)
    const b = fish()
    const crest = floatAt(w, b.pos[0], b.pos[2], K.span, { depth: () => 40 }).y
    if (i > 60) off = Math.max(off, Math.abs(b.pos[1] - (crest - K.float)))
    rode = Math.min(rode, b.pos[1])
    ride = Math.max(ride, b.pos[1])
    leaned = Math.max(leaned, Math.abs(b.pitch), Math.abs(b.roll))
  }
  expect(off).toBeLessThan(1e-9)
  // the sea at this amplitude moves it up and down by tens of centimetres, and tilts it
  expect(ride - rode).toBeGreaterThan(0.1)
  expect(leaned).toBeGreaterThan(0.01)
})
