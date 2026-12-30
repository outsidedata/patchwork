// spell3d's rules on a game the test writes to a folder of its own: a manager and one child, `yard`, with a plugin `stand`
// that stands in for the ones that play the body, know the bodies and fly the bolts. The body it hands is a clock: a key
// starts a motion and its clip, both of the key's name. What lands on a row is written on that row.
import { afterAll, expect, test } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { boot, type Row, type Scene, type W } from '#engine/engine.ts'
import { load } from '#addons/scenemanager/scenemanager.addon.ts'
import { scenemanager } from '#plugins/scenemanager/scenemanager.sim.ts'
import { written } from '#plugins/loader/loader.sim.ts'
import { cast, drop } from './spell3d.sim.ts'

const DT = 1 / 60
const beat = (seconds: number, on = 'caster') => ({ seconds, on, cues: [] })
const timed = (seconds: number) => ({ gather: beat(seconds), release: beat(0) })
const spells = {
  spark: { key: 'light', damage: 5, story: { cast: { light: timed(0.5) } }, bolt: { speed: 3 } },
  burst: { key: 'heavy', damage: 7, story: { cast: { heavy: timed(0.5) } }, ring: { radius: 4 } },
  shell: { key: 'special', damage: 0, story: { cast: { special: timed(0.5) } }, self: {} },
  gift: { key: 'special', damage: 0, story: { cast: { special: timed(0.5) }, travel: beat(0.4, 'path') }, friend: { range: 5, cone: 20 } },
}
const root = mkdtempSync(join(tmpdir(), 'spell3d-'))
afterAll(() => rmSync(root, { recursive: true, force: true }))
const STAND = `
export const body = (w, me) => ({
  pos: me.data.pos, yaw: me.data.yaw, motion: me.data.motion, clip: me.data.motion, t: me.data.played,
  press(key) { if (me.data.motion !== 'stand') return false; Object.assign(me.data, { motion: key, played: 0 }); return true },
})
export const aim = (w, me, range) => ({ at: me.data.aimed ?? [0, 1, range] })
export const friends = (w, me) => w.all('caster').filter(r => r.id !== me.id).map(r => ({ id: r.id, at: [r.data.pos[0], 1, r.data.pos[2]] }))
export const bodies = w => w.all('caster').map(r => ({ id: r.id, pos: r.data.pos }))
export const strike = (w, row, struck) => w.call(row, 'hit', -1, struck)
export const behaviors = () => ({ bolt: (w, me, n, { n: count, aim, struck }) => { me.data.bolts = [...me.data.bolts, { count, speed: n.speed, aim: aim(9), struck }] } })
`
const sim = (p: string) => JSON.stringify(new URL(p, import.meta.url).pathname)
const YARD = `
import { scenemanager } from ${sim('../scenemanager/scenemanager.sim.ts')}
import { loader } from ${sim('../loader/loader.sim.ts')}
import { run } from ${sim('./spell3d.sim.ts')}
import file from './yard.scene.json' with { type: 'json' }
export const sim = {
  scenemanager, loader,
  probe: { before(_me, _dt, w) { globalThis.spellTest = w } },
  caster: {
    tick(me, dt, w) {
      me.data.played += dt
      if (me.data.motion !== 'stand' && me.data.played > 1) me.data.motion = 'stand'
      run(me, w, dt)
    },
    acts: {
      hit(me, w, seat, s) { me.data.hits = [...me.data.hits, s] },
      given(me, w, seat, s) { me.data.gifts = [...me.data.gifts, s] },
    },
  },
}
export const scene = file
`
let booted = 0
// The yard booted on a spell file, in a folder of its own: a caster, one near it, and one far off.
async function yard(file: Record<string, unknown> = spells, behaviors: string[] = ['stand']) {
  const dir = join(root, String(booted++)), url = `/spell3d-test/${booted}.json`
  mkdirSync(join(dir, 'plugins/stand'), { recursive: true })
  writeFileSync(join(dir, 'plugins/stand/stand.spell3d.ts'), STAND)
  writeFileSync(join(dir, 'yard.sim.ts'), YARD)
  written(url, JSON.stringify({ spells: file }))
  const caster = (x: number) => ({ is: 'caster', pos: [x, 0, 0] })
  writeFileSync(join(dir, 'yard.scene.json'), JSON.stringify({
    world: { loader: { assets: { spells: { type: 'json', url, preload: true } } }, shipped: { plugins: ['stand'] }, spell3d: { sheet: 'spells', mods: { body: 'stand', aim: 'stand', bodies: 'stand', strike: 'stand', friends: 'stand', behaviors } } },
    prefabs: { engine: { dt: DT }, scenemanager: { out: {} }, loader: {}, probe: {}, caster: { pos: [0, 0, 0], yaw: 0, motion: 'stand', played: 0, hits: [], gifts: [], bolts: [], aimed: null, spell: { name: null, motion: null, clip: null, t: 0, with: {}, gone: 0, last: null, sent: [], reached: [] } } },
    actors: [{ is: 'scenemanager' }, { is: 'loader' }, { is: 'probe' }, caster(0), caster(3), caster(9)],
    plugins: ['scenemanager'],
  }))
  const top: Scene = {
    prefabs: { engine: { dt: DT }, scenemanager: { scenes: { yard: { file: 'yard.scene.json', suspend: false } }, dt: DT, entry: 'yard', port: 0 } },
    actors: [{ is: 'scenemanager' }], plugins: ['scenemanager'], seats: 1,
  }
  const truth = boot(top, { scenemanager })
  const child = (await load(truth, pathToFileURL(join(dir, 'game.html')).href)).get('yard')!
  const step = (seconds: number) => { for (let i = 0; i < Math.round(seconds / DT); i++) truth.step(DT) }
  truth.step(DT)
  const [me, near, far] = child.rows.filter((r: Row) => r.kind === 'caster')
  return { me, near, far, w: (globalThis as unknown as { spellTest: W }).spellTest, step }
}

test('a bolt goes off once, at the second its story gives and not before, carrying its damage and what the rule gave it', async () => {
  const { me, w, step } = await yard()
  expect(cast(me, w, 'spark', { ability: 'zap' })).toBe(true)
  step(0.4)
  expect(me.data.bolts).toEqual([])
  expect(me.data.spell).toMatchObject({ name: 'spark', gone: 0 })
  step(1)
  expect(me.data.bolts).toEqual([{ count: 1, speed: 3, aim: { at: [0, 1, 9] }, struck: { damage: 5, by: me.id, spell: 'spark', ability: 'zap' } }])
  expect(me.data.spell).toEqual({ name: null, motion: null, clip: null, t: 0, with: {}, gone: 1, last: { name: 'spark', clip: 'light' }, sent: [], reached: [] })
})

test('a ring strikes everyone in its radius once, and not its caster', async () => {
  const { me, near, far, w, step } = await yard()
  cast(me, w, 'burst'); step(1.2)
  expect(near.data.hits).toMatchObject([{ damage: 7, by: me.id, spell: 'burst' }])
  expect([me.data.hits, far.data.hits]).toEqual([[], []])
})

test('a spell on its caster is given to the caster alone, and is no blow', async () => {
  const { me, near, w, step } = await yard()
  cast(me, w, 'shell'); step(1.2)
  expect(me.data.gifts).toMatchObject([{ spell: 'shell', by: me.id }])
  expect([me.data.hits, near.data.hits, near.data.gifts]).toEqual([[], [], []])
})

test('the second a spell goes off is the story\'s alone: moved in the file, it moves', async () => {
  const at = async (start: number) => {
    const { me, w, step } = await yard({ burst: { ...spells.burst, story: { cast: { heavy: timed(start) } } } })
    cast(me, w, 'burst')
    let n = 0
    while (!me.data.spell.gone && n < 90) { step(DT); n++ }
    return n * DT
  }
  expect(await at(0.2)).toBeCloseTo(0.2, 1)
  expect(await at(0.8)).toBeCloseTo(0.8, 1)
})

test('a spell for a friend is on them once it has travelled to them, and on nobody with none where it is aimed', async () => {
  const { me, near, far, w, step } = await yard()
  me.data.aimed = [3, 1, 0]
  cast(me, w, 'gift', { ability: 'guard' }); step(0.6)
  expect(me.data.spell).toMatchObject({ gone: 1, sent: [{ spell: 'gift', to: near.id }], reached: [] })
  expect(near.data.gifts).toEqual([])
  step(0.5)
  expect(near.data.gifts).toMatchObject([{ spell: 'gift', by: me.id, ability: 'guard' }])
  expect(me.data.spell).toMatchObject({ sent: [], reached: [{ n: 1, spell: 'gift', on: [near.id] }] })
  me.data.aimed = [0, 1, 9]
  cast(me, w, 'gift'); step(1.5)
  expect([me.data.gifts, near.data.gifts.length, far.data.gifts]).toEqual([[], 1, []])
})

test('a cast the body is knocked out of, or the rule drops, never goes off; the next one does', async () => {
  const { me, near, w, step } = await yard()
  cast(me, w, 'burst'); step(0.3)
  Object.assign(me.data, { motion: 'flinch', played: 0 }); step(1.2)
  expect(me.data.spell).toMatchObject({ name: null, gone: 0 })
  cast(me, w, 'burst'); step(0.3); drop(me); step(1)
  expect(near.data.hits).toEqual([])
  cast(me, w, 'burst'); step(1.2)
  expect(near.data.hits).toHaveLength(1)
})

test('a key the body will not play casts nothing, and leaves the cast under way as it was', async () => {
  const { me, near, w, step } = await yard()
  cast(me, w, 'burst'); step(0.2)
  expect(cast(me, w, 'spark')).toBe(false)
  step(1)
  expect(near.data.hits).toHaveLength(1)
  expect(me.data.bolts).toEqual([])
})

test('two casters in one step, each its own spell', async () => {
  const { me, near, w, step } = await yard()
  cast(me, w, 'burst'); cast(near, w, 'spark'); step(1.2)
  expect(near.data.hits).toHaveLength(1)
  expect(near.data.bolts.map((b: { struck: { by: number } }) => b.struck.by)).toEqual([near.id])
})

test('a spell nobody can deliver, and one the file has not, throw naming it', async () => {
  const none = await yard(spells, [])
  cast(none.me, none.w, 'spark')
  expect(() => none.step(1)).toThrow(/no behavior for the spell spark, of the word bolt/)
  const { me, w } = await yard()
  expect(() => cast(me, w, 'fireball')).toThrow(/no spell fireball/)
})
