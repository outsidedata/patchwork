// world3d's interactions: a place's door used by a row standing before it. The test writes a manager and one child,
// `yard`, which `load` boots as a game's would: its place `yard`'s shapes file, a door's leaf a bone carries, and its
// interactions file, the door on a hinge at the origin swinging 90 degrees round up over one second. The `world3d` row
// holds the door; shapes3d's carry mod is world3d's. Its `probe` hands the test the child's `w`. Its nav file holds one
// link, a lever (`lever`, 20 m east) the trigger of a gate (`gate`, 24 m east), as a solver writes one.
import { afterAll, expect, test } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { boot, type Row, type Scene, type W } from '#engine/engine.ts'
import { load } from '#addons/scenemanager/scenemanager.addon.ts'
import { scenemanager } from '#plugins/scenemanager/scenemanager.sim.ts'
import { written } from '#plugins/loader/loader.sim.ts'
import { shapes as held } from '#plugins/shapes3d/shapes3d.sim.ts'
import { interact, offered, opening } from './world3d.sim.ts'
import { linksOf, used, type Interactive } from './world3d.interactions.ts'

const DT = 1 / 60
const at = '/world3d-interactions-test/'
// a leaf 1 m long along x from the hinge at the origin, shut across z = 0
written(`${at}yard.shapes3d.json`, JSON.stringify({
  kinds: { leaf: { shape: { box: { size: [0.1, 2, 1] } } }, arm: { shape: { box: { size: [0.05, 0.1, 5.2] } } } },
  shapes: [{ kind: 'leaf', pos: [0.5, 0, 0], yaw: Math.PI / 2, bone: 'door leaf' },
    // a boom's arm, as pro-ng bakes boom_barrier's: 5.2 m along x from x 9.3, 0.9 to 1.0 m up, its hub at x 10
    { kind: 'arm', pos: [11.9, 0.9, 0], yaw: Math.PI / 2, bone: 'boom arm' }],
}))
const DOOR: Interactive = {
  kind: 'door', interaction: 'door', at: [0.5, 1, 0], reach: 1.6, start: 'shut',
  states: { shut: { clip: 'shut', word: 'Open' }, open: { clip: 'open', word: 'Shut' } },
  next: { shut: 'open', open: 'shut' },
  clips: { open: { seconds: 1 }, shut: { seconds: 1 } },
  bones: { 'door leaf': { pivot: [0, 0, 0], clips: { open: { turn: [[0, 0], [1, 90]] }, shut: { turn: [[0, 90], [1, 0]] } } } },
}
// the boom lifts 85 degrees round the level axis z through its hub, as boom_barrier's `lift` does
const BOOM: Interactive = {
  kind: 'boom', interaction: 'boom', at: [10, 1, -0.8], reach: 1.6, start: 'down',
  states: { down: { clip: 'lower', word: 'Raise' }, up: { clip: 'lift', word: 'Lower' } },
  next: { down: 'up', up: 'down' },
  clips: { lift: { seconds: 3 }, lower: { seconds: 3 } },
  bones: { 'boom arm': { pivot: [10, 0.95, 0], clips: { lift: { turn: [[0, 0], [3, 85]], axis: [0, 0, 1] }, lower: { turn: [[0, 85], [3, 0]], axis: [0, 0, 1] } } } },
}
// a lever and a gate, each the door's states and clips moving no bone, standing at their own points
const LEVER: Interactive = { ...DOOR, kind: 'lever', interaction: 'lever', at: [20, 1, 0], bones: {} }
const GATE: Interactive = { ...DOOR, kind: 'gate', interaction: 'gate', at: [24, 1, 0], bones: {} }
written(`${at}yard.interactions.json`, JSON.stringify({ things: { door: DOOR, boom: BOOM, lever: LEVER, gate: GATE } }))
written(`${at}yard.nav.json`, JSON.stringify({
  places: [{ point: { at: [24, 0, 0] }, data: { nav3d: { tags: ['lever to gate'] }, world3d_trigger: 'lever', world3d_target: 'gate' } }],
  ways: [],
}))

const json = (url: string) => ({ type: 'json', url, preload: true })
const yard = {
  world: {
    loader: { assets: { 'yard.shapes3d': json(`${at}yard.shapes3d.json`), 'yard.interactions': json(`${at}yard.interactions.json`), 'yard.nav': json(`${at}yard.nav.json`) } },
    world3d: { place: 'yard' },
    shapes3d: { mods: { shapes: ['world3d'], carry: ['world3d'] } },
  },
  prefabs: { engine: { dt: DT }, scenemanager: { out: {} }, loader: {}, world3d: { peopled: true }, probe: {} },
  actors: [{ is: 'scenemanager' }, { is: 'loader' }, { is: 'world3d' }, { is: 'probe' }],
  plugins: ['scenemanager'],
}

const dir = mkdtempSync(join(tmpdir(), 'world3d-interactions-'))
const path = (p: string) => JSON.stringify(new URL(p, import.meta.url).pathname)
writeFileSync(join(dir, 'yard.scene.json'), JSON.stringify({ ...yard, world: { ...yard.world, scenemanager: { home: pathToFileURL(dir + '/').href } } }))
writeFileSync(join(dir, 'yard.sim.ts'), `
import { scenemanager } from ${path('../scenemanager/scenemanager.sim.ts')}
import { loader } from ${path('../loader/loader.sim.ts')}
import { world3d } from ${path('./world3d.sim.ts')}
import file from './yard.scene.json' with { type: 'json' }
export const sim = { scenemanager, loader, world3d, probe: { before(_me, _dt, w) { globalThis.world3dDoor = w } } }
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
  const steps = (n: number) => { for (let k = 0; k < n; k++) child.step(DT) }
  steps(2)
  return { w: (globalThis as { world3dDoor?: W }).world3dDoor!, steps }
}

// the leaf's middle on the ground, as shapes3d holds it now
const leaf = (w: W) => held(w).find(s => s.kind === 'leaf')!.shape.box.pos as number[]

test('a row before the shut door, facing it, is offered it; behind it or out of reach, nothing', async () => {
  const { w } = await booted()
  const by = (pos: number[], yaw: number) => ({ data: { pos, yaw } }) as unknown as Row
  // standing a metre south of the door's point (z -1), facing north (+z: yaw 0)
  expect(offered(w, by([0.5, 0, -1], 0))).toBe('door')
  expect(offered(w, by([0.5, 0, -1], Math.PI))).toBeUndefined()
  expect(offered(w, by([0.5, 0, -3], 0))).toBeUndefined()
})

test('used, the door opens over its clip, its leaf\'s walk shape swinging round the hinge with it', async () => {
  const { w, steps } = await booted()
  expect(leaf(w)).toEqual([0.5, 0, 0])
  const by = w.all('world3d')[0]
  by.data.pos = [0.5, 0, -1]
  by.data.yaw = 0
  expect(interact(w, by)).toBe('door')
  steps(30)
  // half way: 45 degrees round up through the hinge
  const half = leaf(w)
  expect(half[0]).toBeCloseTo(0.5 * Math.cos(Math.PI / 4), 1)
  expect(half[2]).toBeCloseTo(-0.5 * Math.sin(Math.PI / 4), 1)
  steps(40)
  // open: square to the wall, along -z from the hinge
  const open = leaf(w)
  expect(open[0]).toBeCloseTo(0, 3)
  expect(open[2]).toBeCloseTo(-0.5, 3)
  expect(w.all('world3d')[0].data.things.door).toEqual({ state: 'open', t: 1 })
})

test('used mid-swing, the door turns back from where it stands, never jumping', () => {
  // 0.3 s into opening it stands at 27 degrees; shutting, 27 degrees is 0.7 s into the shut clip
  const back = used(DOOR, { state: 'open', t: 0.3 })
  expect(back.state).toBe('shut')
  expect(back.t).toBeCloseTo(0.7, 2)
})

test('used, the boom lifts round its level hub, its arm\'s walk shape standing upright round the raised arm', async () => {
  const { w, steps } = await booted()
  const arm = () => held(w).find(s => s.kind === 'arm')!.shape.box as { pos: number[]; size: number[] }
  // down: across the road, its underside 0.9 m up
  expect(arm().pos).toEqual([11.9, 0.9, 0])
  const by = w.all('world3d')[0]
  by.data.pos = [10, 0, -1.5]
  by.data.yaw = 0
  expect(interact(w, by)).toBe('boom')
  steps(200)
  expect(w.all('world3d')[0].data.things.boom).toEqual({ state: 'up', t: 3 })
  // up: 85 degrees, the arm's far end 4.5 m out from the hub now about 4.5 m over it; the box upright round it, under
  // half a metre across the road and its foot well over a walker's head
  const up = arm()
  expect(up.size[2]).toBeLessThan(0.6)
  expect(up.size[1]).toBeGreaterThan(5)
  expect(up.pos[1]).toBeLessThan(1)
  expect(up.pos[1] + up.size[1]).toBeGreaterThan(5)
  // the road beyond a metre from the hub is open: nothing of the arm over it
  expect(up.pos[0] + up.size[2] / 2).toBeLessThan(10.6)
})

test('a nav place naming a trigger and a target is a link: each trigger\'s targets, in the file\'s order', () => {
  expect(linksOf([
    { data: { nav3d: { tags: ['inside the door'] } } },
    { data: { world3d_trigger: 'room/lever', world3d_target: 'room/west door' } },
    {},
    { data: { world3d_trigger: 'room/lever', world3d_target: 'room/east door' } },
  ])).toEqual({ 'room/lever': ['room/west door', 'room/east door'] })
})

test('the lever is offered; the gate it triggers never is', async () => {
  const { w } = await booted()
  const by = (pos: number[], yaw: number) => ({ data: { pos, yaw } }) as unknown as Row
  expect(offered(w, by([20, 0, -1], 0))).toBe('lever')
  expect(offered(w, by([24, 0, -1], 0))).toBeUndefined()
})

test('used, the lever moves and the gate with it; used again, both go back; the door is not touched', async () => {
  const { w, steps } = await booted()
  const by = w.all('world3d')[0]
  by.data.pos = [20, 0, -1]
  by.data.yaw = 0
  expect(interact(w, by)).toBe('lever')
  steps(70)
  const things = () => w.all('world3d')[0].data.things
  expect(things().lever).toEqual({ state: 'open', t: 1 })
  expect(things().gate).toEqual({ state: 'open', t: 1 })
  expect(things().door).toEqual({ state: 'shut', t: 1 })
  expect(interact(w, by)).toBe('lever')
  steps(70)
  expect(things().lever).toEqual({ state: 'shut', t: 1 })
  expect(things().gate).toEqual({ state: 'shut', t: 1 })
})

test('a row before the gate pressing uses nothing: the gate stays shut', async () => {
  const { w, steps } = await booted()
  const by = w.all('world3d')[0]
  by.data.pos = [24, 0, -1]
  by.data.yaw = 0
  expect(interact(w, by)).toBeUndefined()
  steps(70)
  expect(w.all('world3d')[0].data.things.gate).toEqual({ state: 'shut', t: 1 })
})

test('an NPC at the shut door opens it and waits its clip; at it opening, the rest; at it open, nothing', async () => {
  const { w, steps } = await booted()
  const things = () => w.all('world3d')[0].data.things
  expect(opening(w, 'door')).toBe(1)
  expect(things().door).toEqual({ state: 'open', t: 0 })
  steps(30)
  // a second NPC comes to it opening: it is not used again, it waits the rest
  expect(opening(w, 'door')).toBeCloseTo(0.5, 5)
  expect(things().door.state).toBe('open')
  steps(40)
  expect(opening(w, 'door')).toBe(0)
  expect(things().door).toEqual({ state: 'open', t: 1 })
})

test('an NPC at a gate a lever triggers opens the gate alone; a door the file has not throws', async () => {
  const { w } = await booted()
  const things = () => w.all('world3d')[0].data.things
  expect(opening(w, 'gate')).toBe(1)
  expect(things().gate).toEqual({ state: 'open', t: 0 })
  expect(things().lever).toEqual({ state: 'shut', t: 1 })
  expect(() => opening(w, 'cellar door')).toThrow('the place\'s interactions file has no cellar door')
})
