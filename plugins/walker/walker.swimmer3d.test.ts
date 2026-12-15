// walker's mod for swimmer3d, named by the scene's `world.swimmer3d.mods.wade` and `walk`. The test writes a
// manager and a child, which `load` boots as a game's would: a shore of the test's own (a plugin `land` hands
// walker its height and depth and swimmer3d its bed and depth, shipped in the child's folder as a game's own
// is) sloping down along −x into water 3 m deep, a `croc` that walker and swimmer3d both have numbers for and an
// `eel` that only swimmer3d has. The croc is walked down the shore by walker's own `walk`, swims once the water
// is deeper than its walker kind's wade, and walks out again; the eel has no wade and swims. The child's `probe`
// hands the test its `w`.
import { afterAll, expect, test } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { boot, type Scene, type W } from '#engine/engine.ts'
import { load, mod } from '#addons/scenemanager/scenemanager.addon.ts'
import { scenemanager } from '#plugins/scenemanager/scenemanager.sim.ts'
import { waterOf, type Numbers as Swims } from '#plugins/swimmer3d/swimmer3d.sim.ts'
import { stand, type Numbers as Walks } from './walker.sim.ts'
import { wade, walk } from './walker.swimmer3d.ts'

const DT = 1 / 60
const WALKS: Walks = {
  radius: 0.4, height: 0.6, accel: 6, turnRate: 4, gravity: 9.8, jumpH: 0, step: 0.3, maxSlope: 0.8, slopeBand: 0.1,
  slide: 2, wade: 0.6, span: 0.25, probe: 0.4, seekSpeed: 1,
}
const SWIMS: Swims = {
  radius: 0.4, accel: 3, turnRate: 4, turnMax: 4, rise: 1, sink: 1, buoyancy: 0.5, float: 0.2, clearance: 0.2,
  span: 1, bank: 0, bankMax: 0, pitch: 0, pitchMax: 0.3, lean: 6, seekSpeed: 1,
}
const BODY = {
  pos: [0, 0, 0], yaw: 0, vel: [0, 0, 0], grounded: true, sliding: false, speed: 0, want: [0, 0], face: null, jump: false,
  side: 0, turned: 0, pitch: 0, roll: 0, swimming: false, afloat: false,
}

const dir = mkdtempSync(join(tmpdir(), 'walker-swimmer3d-'))
const path = (p: string) => JSON.stringify(new URL(p, import.meta.url).pathname)
writeFileSync(join(dir, 'shore.scene.json'), JSON.stringify({
  world: {
    shipped: { plugins: ['land'] },
    walker: { kinds: { croc: WALKS }, mods: { height: 'land', depth: 'land' } },
    swimmer3d: { kinds: { croc: SWIMS, eel: SWIMS }, mods: { bed: 'land', depth: 'land', wade: 'walker', walk: 'walker' } },
  },
  prefabs: { engine: { dt: DT }, scenemanager: { out: {} }, croc: BODY, eel: BODY, probe: {} },
  actors: [{ is: 'scenemanager' }, { is: 'croc', pos: [6, 1.2, 0] }, { is: 'eel', pos: [6, 1.2, 4] }, { is: 'probe' }],
  plugins: ['scenemanager'],
}))
writeFileSync(join(dir, 'shore.sim.ts'), `
import { scenemanager } from ${path('../scenemanager/scenemanager.sim.ts')}
import { move, waterOf } from ${path('../swimmer3d/swimmer3d.sim.ts')}
import file from './shore.scene.json' with { type: 'json' }
const mover = { tick(me, dt, w) { move(me, w, dt, waterOf(w)) } }
export const sim = {
  scenemanager, croc: mover, eel: mover,
  probe: { before(_me, _dt, w) { globalThis.walkerSwimmer3d = w } },
}
export const scene = file
`)
// The shore: the bed rises 0.2 m a metre along +x from a floor 3 m down, the waterline at x = 0.
mkdirSync(join(dir, 'plugins', 'land'), { recursive: true })
const shore = `
const ground = (x) => Math.max(-3, 0.2 * x)
export const height = (w, x, z) => ground(x)
export const depth = (w, x, z) => Math.max(0, -ground(x))
export const bed = height
`
writeFileSync(join(dir, 'plugins', 'land', 'land.walker.ts'), shore)
writeFileSync(join(dir, 'plugins', 'land', 'land.swimmer3d.ts'), shore)
writeFileSync(join(dir, 'plugins', 'land', 'land.plugin.ts'), 'export function land() { return {} }\n')
afterAll(() => rmSync(dir, { recursive: true }))

async function booted() {
  const top: Scene = {
    prefabs: { engine: { dt: DT }, scenemanager: { scenes: { shore: { file: 'shore.scene.json', suspend: false } }, dt: DT, entry: 'shore', port: 0 } },
    actors: [{ is: 'scenemanager' }],
    plugins: ['scenemanager'],
    seats: 1,
  }
  const child = (await load(boot(top, { scenemanager }), pathToFileURL(dir + '/').href)).get('shore')!
  child.step(DT)
  const w = (globalThis as { walkerSwimmer3d?: W }).walkerSwimmer3d!
  return { child, w, row: (kind: string) => child.rows.find(r => r.kind === kind)! }
}

test('the scene\'s wade and walk are walker\'s: the wade of the row\'s walker kind, none for a kind walker lacks', async () => {
  const { w, row } = await booted()
  expect(mod(w.world, 'swimmer3d', 'wade')).toBe(wade)
  expect(mod(w.world, 'swimmer3d', 'walk')).toBe(walk)
  expect(wade(w, row('croc'))).toBe(WALKS.wade)
  expect(wade(w, row('eel'))).toBeUndefined()
})

test('a croc is walked down the shore by walker, swims past its wade, and is walked out again; an eel only swims', async () => {
  const { child, w, row } = await booted()
  const water = waterOf(w)
  const croc = row('croc'), eel = row('eel')
  croc.data.want = [-1, 0]
  eel.data.want = [-1, 0]
  let deepestWalked = 0, entered = NaN
  for (let i = 0; i < 20 / DT; i++) {
    const was = croc.data.swimming
    child.step(DT)
    const [x, y] = croc.data.pos
    if (!croc.data.swimming) {
      deepestWalked = Math.max(deepestWalked, water.depth(x, 0))
      // walked by walker, it stands on the shore as walker stands a body
      if (croc.data.grounded && water.depth(x, 0) > 0) expect(y).toBeCloseTo(stand(WALKS, { height: (a) => Math.max(-3, 0.2 * a), solids: () => [] }, x, 0), 9)
    } else if (!was) entered = x
    expect(eel.data.swimming).toBe(false)
  }
  expect(deepestWalked).toBeLessThanOrEqual(WALKS.wade)
  // the water is the wade deep at x = −3; it takes to it a radius short of there, at the point it looks ahead to
  expect(entered).toBeCloseTo(-3 + SWIMS.radius, 1)
  expect(croc.data.swimming).toBe(true)
  expect(croc.data.pos[1]).toBeCloseTo(-SWIMS.float, 6)
  // the eel, which walker has no numbers for, swam the whole way: it was never walked down the shore's bed
  expect(eel.data.pos[1]).toBeCloseTo(-SWIMS.float, 6)
  croc.data.want = [1, 0, 0]
  let left = NaN
  for (let i = 0; i < 20 / DT; i++) {
    const was = croc.data.swimming
    child.step(DT)
    if (was && !croc.data.swimming) left = croc.data.pos[0]
  }
  expect(left).toBeGreaterThanOrEqual(-3 - 1e-9)
  expect(left).toBeCloseTo(-3, 1)
  expect(croc.data.swimming).toBe(false)
  expect(croc.data.want).toEqual([1, 0])
  const [x, y] = croc.data.pos
  expect(x).toBeGreaterThan(5)
  expect(y).toBeCloseTo(0.2 * x, 6)
})
