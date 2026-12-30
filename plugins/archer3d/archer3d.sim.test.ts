// archer3d's rules on a game the test writes to a folder of its own: a manager and one child, `butts`, with a plugin
// `stand` that stands in for the ones that play the body and fly the arrows. The body it hands is a clock: a key starts
// a motion, and the motion after it follows once its seconds are up. An arrow let go is written on the archer's row.
import { afterAll, expect, test } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { boot, type Row, type Scene, type W } from '#engine/engine.ts'
import { load } from '#addons/scenemanager/scenemanager.addon.ts'
import { scenemanager } from '#plugins/scenemanager/scenemanager.sim.ts'
import { written } from '#plugins/loader/loader.sim.ts'
import { drop, pull, stow } from './archer3d.sim.ts'

const DT = 1 / 60
const bow = {
  item: 'bow',
  grip: { at: [0, 0, 0.4], turn: [0, 0, 0] },
  string: { relaxed: [0, -0.1, 0.4], full: [0, -0.6, 0.4], hand: { at: [0, 0, 0], turn: [0, 0, 0] } },
  motions: { equip: 'equip', ready: 'ready', draw: 'draw', drawn: 'drawn', loose: 'loose', disarm: 'disarm' },
  keys: { out: 'out', draw: 'draw', loose: 'loose', drop: 'drop', away: 'away' },
  drops: ['dodge'],
  draws: [{ t: 0, flight: 'slow', damage: 20 }, { t: 0.5, flight: 'fast', damage: 50 }],
  nock: [0.1, 1.5, 0.2],
  range: 100,
  arrow: { model: 'arrow', sink: 0.1, stand: 5, from: 0.1 },
  bend: { clip: 'bow_draw', seconds: 1.2, from: 0.1, over: 0.2 },
}
const heavy = { ...bow, draws: [{ t: 0, flight: 'fast', damage: 90 }] }

const root = mkdtempSync(join(tmpdir(), 'archer3d-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))
const STAND = `
const KEYS = { out: [[null], 'equip'], draw: [['ready'], 'draw'], loose: [['drawn'], 'loose'], drop: [['draw', 'drawn'], 'ready'], away: [['ready'], 'disarm'] }
export const body = (w, me) => ({
  over: me.data.over, under: me.data.under, pos: me.data.pos,
  motions: ['equip', 'ready', 'draw', 'drawn', 'loose', 'disarm', 'dodge', 'stand'], keys: Object.keys(KEYS),
  press(key) {
    const [from, to] = KEYS[key]
    if (!from.includes(me.data.over)) return false
    Object.assign(me.data, { over: to, played: 0 })
    return true
  },
})
export const eye = (w, me) => ({ from: [me.data.pos[0], 1.6, me.data.pos[2]], dir: me.data.look })
export const loose = w => ({ flights: ['slow', 'fast'], fire(arrow) { const me = w.get(arrow.from); me.data.arrows = [...me.data.arrows, structuredClone(arrow)] } })
`
const sim = (p: string) => JSON.stringify(new URL(p, import.meta.url).pathname)
const BUTTS = `
import { scenemanager } from ${sim('../scenemanager/scenemanager.sim.ts')}
import { loader } from ${sim('../loader/loader.sim.ts')}
import { run } from ${sim('./archer3d.sim.ts')}
import file from './butts.scene.json' with { type: 'json' }
const NEXT = { equip: [0.2, 'ready'], draw: [0.3, 'drawn'], loose: [0.2, 'ready'], disarm: [0.2, null] }
export const sim = {
  scenemanager, loader,
  probe: { before(_me, _dt, w) { globalThis.archerTest = w } },
  archer: { tick(me, dt, w) {
    const next = NEXT[me.data.over]
    me.data.played += dt
    if (next && me.data.played > next[0]) Object.assign(me.data, { over: next[1], played: 0 })
    run(me, w, dt)
  } },
}
export const scene = file
`

let booted = 0
// The butts booted on an archery file, in a folder of their own, two archers on them, the second with the bow `other`.
async function butts(bows: Record<string, unknown>, other = 'yew') {
  const dir = join(root, String(booted++)), url = `/archer3d-test/${booted}.json`
  mkdirSync(join(dir, 'plugins/stand'), { recursive: true })
  writeFileSync(join(dir, 'plugins/stand/stand.archer3d.ts'), STAND)
  writeFileSync(join(dir, 'butts.sim.ts'), BUTTS)
  written(url, JSON.stringify({ bows }))
  const archer = (name: string, x: number) => ({ is: 'archer', pos: [x, 0, 0], bow: { name } })
  writeFileSync(join(dir, 'butts.scene.json'), JSON.stringify({
    world: { loader: { assets: { archery: { type: 'json', url, preload: true } } }, shipped: { plugins: ['stand'] }, archer3d: { sheet: 'archery', mods: { body: 'stand', eye: 'stand', loose: 'stand' } } },
    prefabs: { engine: { dt: DT }, scenemanager: { out: {} }, loader: {}, probe: {}, archer: { pos: [0, 0, 0], look: [0, 0, 1], over: null, under: 'stand', played: 0, arrows: [], bow: { name: 'yew' } } },
    actors: [{ is: 'scenemanager' }, { is: 'loader' }, { is: 'probe' }, archer('yew', 0), archer(other, 4)],
    plugins: ['scenemanager'],
  }))
  const top: Scene = {
    prefabs: { engine: { dt: DT }, scenemanager: { scenes: { butts: { file: 'butts.scene.json', suspend: false } }, dt: DT, entry: 'butts', port: 0 } },
    actors: [{ is: 'scenemanager' }], plugins: ['scenemanager'], seats: 1,
  }
  const truth = boot(top, { scenemanager })
  const child = (await load(truth, pathToFileURL(join(dir, 'game.html')).href)).get('butts')!
  const step = (seconds: number) => { for (let i = 0; i < Math.round(seconds / DT); i++) truth.step(DT) }
  truth.step(DT)
  const w = (globalThis as unknown as { archerTest: W }).archerTest
  const [me, two] = child.rows.filter((r: Row) => r.kind === 'archer')
  return { me, two, w, step }
}
async function ready(bows: Record<string, unknown> = { yew: bow, heavy }) {
  const at = await butts(bows, 'heavy' in bows ? 'heavy' : 'yew')
  for (const a of [at.me, at.two]) stow(a, at.w)
  at.step(0.4)
  expect(at.me.data.bow.state).toBe('ready')
  return at
}

test('let go before the bow is drawn, nothing leaves; let go drawn, one arrow, by the last draw reached', async () => {
  const { me, step } = await ready()
  pull(me, true); step(0.2); pull(me, false); step(0.5)
  expect(me.data.arrows).toEqual([])
  expect(me.data.bow).toMatchObject({ state: 'ready', shots: 0 })

  pull(me, true); step(0.4); pull(me, false); step(0.6)
  expect(me.data.arrows).toHaveLength(1)
  expect(me.data.arrows[0]).toMatchObject({ flight: 'slow', damage: 20, from: me.id, range: 100 })

  pull(me, true); step(1); pull(me, false); step(0.6)
  expect(me.data.arrows).toHaveLength(2)
  expect(me.data.arrows[1]).toMatchObject({ flight: 'fast', damage: 50 })
  expect(me.data.arrows[1].n).not.toBe(me.data.arrows[0].n)
})

test('the arrow leaves from the nock, right, up and ahead of the way the archer looks', async () => {
  const { me, step } = await ready()
  me.data.look = [1, 0, 0] // along +x, so its right is +z
  pull(me, true); step(0.4); pull(me, false); step(0.1)
  const at = me.data.arrows[0].at
  for (const [i, v] of [0.2, 1.5, 0.1].entries()) expect(at[i]).toBeCloseTo(v)
})

test('held on through a shot, the next draw begins by itself and shoots nothing until it is let go', async () => {
  const { me, step } = await ready()
  pull(me, true); step(0.5); pull(me, false); step(DT); pull(me, true); step(1)
  expect(me.data.bow.state).toBe('drawn')
  expect(me.data.arrows).toHaveLength(1)
})

test('two archers in one step, each by its own bow', async () => {
  const { me, two, step } = await ready()
  for (const a of [me, two]) pull(a, true)
  step(0.4)
  for (const a of [me, two]) pull(a, false)
  step(0.1)
  expect(me.data.arrows.map((a: { from: number; damage: number }) => [a.from, a.damage])).toEqual([[me.id, 20]])
  expect(two.data.arrows.map((a: { from: number; damage: number }) => [a.from, a.damage])).toEqual([[two.id, 90]])
})

test('a draw is dropped with no arrow when the body dodges, and none begins until it is done', async () => {
  const { me, step } = await ready()
  pull(me, true); step(0.5)
  expect(me.data.bow.state).toBe('drawn')
  me.data.under = 'dodge'; step(0.4)
  expect(me.data.bow.state).toBe('ready')
  pull(me, false); me.data.under = 'stand'; step(0.4)
  expect(me.data.arrows).toEqual([])
})

test('a rule drops a draw: no arrow leaves, and none begins until the draw is pressed again', async () => {
  const { me, w, step } = await ready()
  pull(me, true); step(0.5)
  drop(me, w); step(0.5)
  expect(me.data.bow).toMatchObject({ state: 'ready', held: false, shots: 0 })
  expect(me.data.arrows).toEqual([])
  pull(me, true); step(0.5)
  expect(me.data.bow.state).toBe('drawn')
})

test('put away, no draw begins; taken out again, one does', async () => {
  const { me, w, step } = await ready()
  stow(me, w); step(0.4)
  expect(me.data.bow.state).toBe('away')
  pull(me, true); step(0.5)
  expect(me.data.bow.state).toBe('away')
  pull(me, false); stow(me, w); step(0.4); pull(me, true); step(0.4)
  expect(me.data.bow.state).toBe('drawn')
})

test('a file that is wrong throws, naming the bow and the field', async () => {
  const wrong = async (b: unknown) => { const { me, w } = await butts({ yew: b }); stow(me, w) }
  const { nock: _, ...none } = bow
  await expect(wrong({ ...bow, weight: 2 })).rejects.toThrow(/yew has weight/)
  await expect(wrong(none)).rejects.toThrow(/yew's nock/)
  await expect(wrong({ ...bow, grip: { at: [0, 0], turn: [0, 0, 0] } })).rejects.toThrow(/yew's grip\.at/)
  await expect(wrong({ ...bow, draws: [{ t: 0.2, flight: 'slow', damage: 1 }] })).rejects.toThrow(/yew's draws/)
  await expect(wrong({ ...bow, draws: [{ t: 0, flight: 'lob', damage: 1 }] })).rejects.toThrow(/yew's draws names lob/)
  await expect(wrong({ ...bow, motions: { ...bow.motions, draw: 'heave' } })).rejects.toThrow(/yew's motions names heave/)
})
